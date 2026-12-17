import { afterEach, expect, it, vi } from "vitest"
import { Blob as NodeBlob } from "node:buffer"
import { createDramaPreloader } from "./preloader-runtime"
const media = (id: string) => ({
  kind: "video",
  reference: { type: "media", id },
  url: `https://storage.example.test/${id}.mp4`,
})
function setup() {
  const OriginalURL = URL
  let count = 0
  vi.stubGlobal("Blob", NodeBlob)
  vi.stubGlobal(
    "URL",
    class extends OriginalURL {
      static createObjectURL() {
        return `blob:cache-${++count}`
      }
      static revokeObjectURL = vi.fn()
    }
  )
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
it("fully caches unique media in graph order with bounded concurrency and no fetch on branch changes", async () => {
  setup()
  let active = 0,
    max = 0
  const fetch = vi.fn<(url: string) => Promise<Response>>(async () => {
    active++
    max = Math.max(max, active)
    await Promise.resolve()
    active--
    return new Response("video", { headers: { "content-type": "video/mp4" } })
  })
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader()
  const one = media("one"),
    two = media("two"),
    three = media("three")
  const result = await cache.warmAll(
    [
      { id: "start", media: one, choices: [{ targetNodeId: "end" }] },
      { id: "other", media: three },
      { id: "end", media: two },
      { id: "repeat", media: one },
    ],
    "start"
  )
  expect(result).toMatchObject({ ready: 3, total: 3, failed: 0 })
  expect(max).toBeLessThanOrEqual(2)
  expect(fetch.mock.calls.map((call) => String(call[0]))).toEqual([
    one.url,
    two.url,
    three.url,
  ])
  await cache.get(one)
  await cache.get(two)
  expect(fetch).toHaveBeenCalledTimes(3)
  cache.dispose()
})
it("retains completed files and retries only failed downloads", async () => {
  setup()
  let fail = true
  const fetch = vi.fn(
    async (url: string) =>
      new Response("video", { status: url.includes("two") && fail ? 503 : 200 })
  )
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader(),
    nodes = [
      { id: "one", media: media("one") },
      { id: "two", media: media("two") },
    ]
  await expect(cache.warmAll(nodes, "one")).rejects.toThrow()
  fail = false
  await cache.warmAll(nodes, "one")
  expect(
    fetch.mock.calls.filter((call) => call[0].includes("one"))
  ).toHaveLength(1)
  expect(
    fetch.mock.calls.filter((call) => call[0].includes("two"))
  ).toHaveLength(2)
  cache.dispose()
})
it("aborts pending prefetch when closed without discarding completed blobs", async () => {
  setup()
  let aborted = false
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => {
            aborted = true
            reject(new DOMException("cancelled", "AbortError"))
          })
        })
    )
  )
  const cache = createDramaPreloader(),
    pending = cache.warmAll([{ id: "one", media: media("one") }], "one")
  await Promise.resolve()
  cache.pause()
  await expect(pending).rejects.toThrow()
  expect(aborted).toBe(true)
  cache.dispose()
})
it("downloads HLS playlists and their segments before reporting ready", async () => {
  setup()
  const fetch = vi.fn(
    async (url: string) =>
      new Response(
        url.endsWith(".m3u8")
          ? "#EXTM3U\n#EXTINF:1,\nclip.ts\n#EXT-X-ENDLIST"
          : "segment"
      )
  )
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader(),
    hls = { kind: "video", url: "https://storage.example.test/story.m3u8" }
  await cache.warmAll([{ id: "one", media: hls }], "one")
  expect(fetch.mock.calls.map((call) => call[0])).toEqual([
    hls.url,
    "https://storage.example.test/clip.ts",
  ])
  expect(await cache.get(hls)).toContain("#drama.m3u8")
  cache.dispose()
})

it("reuses a ready cache from the preview opener without resolving or fetching media", async () => {
  setup()
  const fetch = vi.fn()
  const resolve = vi.fn()
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader({
    getCached: () => "blob:opener-video",
    resolve,
  })
  await cache.warmAll([{ id: "one", media: media("one") }], "one")
  expect(await cache.get(media("one"))).toBe("blob:opener-video")
  expect(cache.peek(media("one"))).toBe("blob:opener-video")
  expect(fetch).not.toHaveBeenCalled()
  expect(resolve).not.toHaveBeenCalled()
  cache.dispose()
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
})

it("automatically renews once after an expired shared media download", async () => {
  setup()
  const resolve = vi
    .fn()
    .mockResolvedValueOnce("https://storage.test/old")
    .mockResolvedValue("https://storage.test/new")
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 403 })
    .mockResolvedValue({ ok: true, blob: async () => new NodeBlob(["video"]) })
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader({ resolve, retryDownload: true })
  expect(await cache.get(media("shared"))).toMatch(/^blob:/)
  expect(resolve).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls.map((call) => call[0])).toEqual([
    "https://storage.test/old",
    "https://storage.test/new",
  ])
  cache.dispose()
})
it("stops renewal after denial without reusing an old URL", async () => {
  setup()
  const resolve = vi
    .fn()
    .mockResolvedValueOnce("https://storage.test/old")
    .mockRejectedValue(new Error("revoked"))
  const fetch = vi.fn().mockResolvedValue({ ok: false, status: 403 })
  vi.stubGlobal("fetch", fetch)
  const cache = createDramaPreloader({ resolve, retryDownload: true })
  await expect(cache.get(media("shared"))).rejects.toThrow("revoked")
  expect(resolve).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenCalledTimes(1)
  cache.dispose()
})

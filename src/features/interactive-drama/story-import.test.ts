import { expect, it } from "vitest"
import { parseStoryBlueprint } from "./story-import"
const blueprint = () => ({
  meta: { startNodeId: "a" },
  passages: [
    {
      id: "a",
      title: "开场",
      position: { x: -100, y: 1200 },
      size: { width: 188, height: 128 },
      media: null,
      choices: [
        {
          id: "choice",
          label: "继续",
          targetNodeId: "b",
          position: { x: 30, y: 78 },
          style: "gold",
          timing: "last3s",
        },
      ],
    },
    {
      id: "b",
      title: "结尾",
      choices: [],
      media: { name: "片段.mp4", kind: "video", url: "./videos/片段.mp4" },
    },
  ],
})
it("accepts exported branches, links, layouts and media references", () => {
  const result = parseStoryBlueprint(blueprint())
  expect(result.passages).toHaveLength(2)
  expect(result.passages[0].choices[0].targetNodeId).toBe("b")
  expect(result.passages[0].position).toEqual({ x: -100, y: 1200 })
  expect(result.passages[1].media?.url).toBe("./videos/片段.mp4")
})
it("rejects invalid graphs without accepting partial content", () => {
  expect(() =>
    parseStoryBlueprint({
      passages: [
        { id: "a", title: "a" },
        { id: "a", title: "b" },
      ],
    })
  ).toThrow()
  const missing = blueprint()
  missing.passages[0].choices[0].targetNodeId = "missing"
  expect(() => parseStoryBlueprint(missing)).toThrow()
  expect(() =>
    parseStoryBlueprint({
      passages: [
        {
          id: "a",
          title: "a",
          choices: [
            { id: "c", label: "x" },
            { id: "c", label: "y" },
          ],
        },
      ],
    })
  ).toThrow()
  expect(() => parseStoryBlueprint({ hello: "unrelated JSON" })).toThrow()
})
it("rejects active media URL schemes and invalid numeric settings", () => {
  const unsafe = blueprint()
  unsafe.passages[1].media!.url = "javascript:alert(1)"
  expect(() => parseStoryBlueprint(unsafe)).toThrow()
  expect(() =>
    parseStoryBlueprint({
      passages: [{ id: "a", title: "a", position: { x: Infinity, y: 0 } }],
    })
  ).toThrow()
})
it("accepts durable server references with no persisted temporary playback URL", () => {
  const parsed = parseStoryBlueprint({
    meta: { formatVersion: 2 },
    passages: [
      {
        id: "cloud",
        title: "服务器视频",
        media: {
          name: "clip.mp4",
          kind: "video",
          reference: { type: "asset", id: "asset-one" },
          url: null,
        },
        choices: [],
      },
    ],
  })
  expect(parsed.passages[0].media?.reference).toEqual({
    type: "asset",
    id: "asset-one",
  })
  expect(parsed.passages[0].media?.url).toBeNull()
})

it("preserves custom button appearance and rejects unsafe images", () => {
  const custom = {
    heightPct: 18,
    rotation: -45,
    radius: 24,
    backgroundColor: "#123456",
    textColor: "#ffffff",
    buttonImage: "data:image/png;base64,aGVsbG8=",
  }
  const data = blueprint()
  Object.assign(data.passages[0].choices[0], custom)
  expect(parseStoryBlueprint(data).passages[0].choices[0]).toMatchObject(custom)
  Object.assign(data.passages[0].choices[0], {
    buttonImage: "javascript:alert(1)",
  })
  expect(() => parseStoryBlueprint(data)).toThrow()
  Object.assign(data.passages[0].choices[0], { buttonImage: "", rotation: 181 })
  expect(() => parseStoryBlueprint(data)).toThrow()
})

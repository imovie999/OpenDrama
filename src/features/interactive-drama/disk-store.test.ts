import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { diskStore, newFolder, parseProject } from "./disk-store";
import type { EditorSnapshot } from "../../../sdk/studio-types";

function memoryFolder() {
  const files = new Map<string, string>();
  const folder = {
    name: "project",
    async getDirectoryHandle() {
      return folder;
    },
    async getFileHandle(name: string, options?: { create: boolean }) {
      if (!options?.create && !files.has(name))
        throw new DOMException("missing", "NotFoundError");
      return {
        getFile: async () => ({ text: async () => files.get(name) }),
        createWritable: async () => {
          let text = "";
          return {
            write: async (data: string) => {
              text = data;
            },
            close: async () => {
              files.set(name, text);
            },
          };
        },
      };
    },
  } as unknown as FileSystemDirectoryHandle;
  return { folder, files };
}
const draft = (id: number): EditorSnapshot => ({
  version: 1,
  state: { nodes: [], assets: [], idCounter: id },
  closed: [],
  panels: [],
  mediaPanel: null,
});
beforeEach(() =>
  vi.stubGlobal("navigator", {
    locks: { request: (_key: string, fn: () => Promise<void>) => fn() },
  }),
);
afterEach(() => vi.unstubAllGlobals());

it("keeps old revisions, limits backups and preserves a restore point", async () => {
  const { folder, files } = memoryFolder();
  const store = diskStore(folder);
  await store.save(draft(1));
  const original = files.get("project.json")!;
  await store.save(draft(1));
  expect(files.get("project.json")).toBe(original);
  await store.save(draft(2));
  const [backup] = await store.backups();
  await expect(store.restore(backup.file, "expired")).rejects.toThrow(
    "备份已更新",
  );
  await store.restore(backup.file);
  expect((await diskStore(folder).load()).state.idCounter).toBe(1);
  expect(
    [...files.values()].some(
      (text) => parseProject(text).snapshot.state.idCounter === 2,
    ),
  ).toBe(true);
  for (let i = 3; i <= 9; i++) await store.save(draft(i), true);
  expect(await store.backups()).toHaveLength(5);
});

it("rejects existing folders, accidental replacement and stale writes", async () => {
  const { folder, files } = memoryFolder();
  await expect(newFolder(folder, "existing")).rejects.toThrow("同名");
  const first = diskStore(folder);
  await first.save(draft(1));
  const second = diskStore(folder);
  await expect(second.save(draft(2))).rejects.toThrow("已有项目");
  await second.load();
  await first.save(draft(3));
  await expect(second.save(draft(4))).rejects.toThrow("其他窗口");
  expect(
    parseProject(files.get("project.json")!).snapshot.state.idCounter,
  ).toBe(3);
});

it("rejects invalid projects, unsafe paths and cloud references before writing", async () => {
  const { folder, files } = memoryFolder();
  const snapshot = draft(1);
  for (const extra of [
    { url: "videos/../other" },
    { url: "file:///test" },
    { reference: { type: "asset", id: "cloud" } },
  ]) {
    snapshot.state.assets = [
      { id: "asset", kind: "video", name: "a", ...extra },
    ];
    await expect(diskStore(folder).save(snapshot)).rejects.toThrow();
    expect(files.size).toBe(0);
  }
  expect(() => parseProject('{"__proto__":{}}')).toThrow();
});

it("retains missing files across edits and reconnects only matching media", async () => {
  const { folder, files } = memoryFolder();
  const snapshot = draft(1);
  snapshot.state.assets = [
    { id: "a", kind: "video", name: "movie.mp4", url: "videos/a.mp4" },
  ];
  await diskStore(folder).save(snapshot);
  const store = diskStore(folder);
  const loaded = await store.load();
  expect(store.missing.get("videos/a.mp4")).toBe("movie.mp4");
  loaded.state.idCounter = 2;
  await store.save(loaded);
  expect(files.get("project.json")).toContain("videos/a.mp4");
  await expect(
    store.reconnect(
      "videos/a.mp4",
      new File([], "a.png", { type: "image/png" }),
    ),
  ).rejects.toThrow("类型");
  await store.reconnect(
    "videos/a.mp4",
    new File(["abc"], "a.mp4", { type: "video/mp4" }),
  );
  expect(store.missing.size).toBe(0);
});

it("copies authorized media once without persisting private metadata or mutating the editor", async () => {
  const { folder, files } = memoryFolder();
  const asset = {
    id: "a",
    name: "clip.mp4",
    kind: "video",
    libraryKey: "remote:private-id",
    url: "https://example.org/stale",
    uploadKey: "upload-secret",
  };
  const snapshot = draft(2);
  snapshot.state.assets = [asset];
  snapshot.state.nodes = [
    { id: "n", title: "test", x: 0, y: 0, choices: [], media: { ...asset } },
  ];
  const resolve = vi.fn().mockResolvedValue("https://example.org/fresh");
  const fetchMedia = vi
    .fn()
    .mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["data"], { type: "video/mp4" }),
    });
  vi.stubGlobal("fetch", fetchMedia);
  await diskStore(folder, { resolve, upload: vi.fn() }).save(snapshot);
  expect(resolve).toHaveBeenCalledWith(
    { type: "media", id: "private-id" },
    true,
  );
  expect(fetchMedia).toHaveBeenCalledOnce();
  expect(fetchMedia).toHaveBeenCalledWith(
    "https://example.org/fresh",
    expect.anything(),
  );
  const text = files.get("project.json")!;
  expect(text).not.toMatch(/private-id|example.org|upload-secret/);
  expect(text.match(/videos\//g)).toHaveLength(2);
  expect(files.size).toBe(2);
  expect(asset.libraryKey).toBe("remote:private-id");
});

it("does not use stale signed URLs or publish a manifest after denied access", async () => {
  const { folder, files } = memoryFolder();
  const snapshot = draft(3);
  snapshot.state.assets = [
    {
      id: "a",
      name: "clip.mp4",
      kind: "video",
      reference: { type: "asset", id: "asset-id" },
      url: "https://example.org/stale",
    },
  ];
  const fetchMedia = vi.fn();
  vi.stubGlobal("fetch", fetchMedia);
  const resolve = vi.fn().mockRejectedValue(new Error("denied"));
  await expect(
    diskStore(folder, { resolve, upload: vi.fn() }).save(snapshot),
  ).rejects.toThrow("denied");
  expect(fetchMedia).not.toHaveBeenCalled();
  expect(files.has("project.json")).toBe(false);
});

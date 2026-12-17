import { repairLibraryReferences } from "../../../sdk/drama-media-recovery";
import type {
  DramaMediaServices,
  DramaMediaReference,
} from "../../../sdk/studio-types";
import { z } from "zod";
import type { EditorSnapshot } from "../../../sdk/studio-types";

type Directory = FileSystemDirectoryHandle;
const manifest = "project.json";
const name = z.string().min(1).max(200);
const media = z.object({
  id: name,
  name: z.string(),
  kind: z.enum(["image", "video", "demo"]),
  reference: z.null().optional(),
  diskPath: z.never().optional(),
  url: z
    .string()
    .regex(
      /^(?:https?:\/\/[^\s"<>]+|(?:videos|images)\/[\w.-]+|\.\/videos\/[^"<>]+)$/i,
    )
    .nullish(),
  gradient: z
    .string()
    .regex(/^[\w#(),.%\s-]*$/)
    .nullish(),
});
const schema = z.object({
  format: z.literal("supervideo.disk.v1"),
  revision: z.string().uuid(),
  savedAt: z.string().datetime(),
  snapshot: z.object({
    version: z.literal(1),
    state: z.object({
      nodes: z.array(
        z.object({
          id: name,
          title: z.string(),
          x: z.number().finite(),
          y: z.number().finite(),
          choices: z.array(z.object({ id: name, label: z.string() })),
          media: media.nullish(),
        }),
      ),
      assets: z.array(media),
    }),
    panels: z.array(
      z.object({ nodeId: name, ui: z.object({ minimized: z.boolean() }) }),
    ),
    closed: z.array(z.string()),
    mediaPanel: z
      .object({ ui: z.object({ minimized: z.boolean() }) })
      .nullable(),
  }),
});
export function parseProject(text: string) {
  const value = JSON.parse(text, (key, item) => {
    if (["__proto__", "constructor", "prototype"].includes(key))
      throw new Error("项目字段无效");
    return item;
  });
  schema.parse(value);
  return value as {
    revision: string;
    savedAt: string;
    snapshot: EditorSnapshot;
  };
}

async function write(folder: Directory, file: string, data: string | Blob) {
  const handle = await folder.getFileHandle(file, { create: true });
  const writer = await handle.createWritable();
  try {
    await writer.write(data);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}
async function read(folder: Directory, file = manifest) {
  return (await (await folder.getFileHandle(file)).getFile()).text();
}
export async function newFolder(parent: Directory, title: string) {
  if (!title || /[\\/:*?"<>|]|[. ]$/.test(title))
    throw new Error("项目名称无效");
  try {
    await parent.getDirectoryHandle(title);
    throw new Error("同名文件夹已存在");
  } catch (error) {
    if ((error as DOMException).name !== "NotFoundError") throw error;
  }
  return parent.getDirectoryHandle(title, { create: true });
}

export function diskStore(folder: Directory, media?: DramaMediaServices) {
  const paths = new Map<string, string>();
  const urls = new Map<string, string>();
  const missing = new Map<string, string>();
  let revision = "";
  let previous = "";
  let lastBackup = 0;
  let signature = "";

  async function mapMedia(snapshot: EditorSnapshot, loading: boolean) {
    const copy = structuredClone(
      media && !loading ? repairLibraryReferences(snapshot) : snapshot,
    );
    for (const key of [
      "shareDraftId",
      "shareRevision",
      "shareCode",
      "sharePending",
    ])
      delete copy.state[key];
    type Asset = {
      url?: string | null;
      name: string;
      missingLocalMedia?: boolean;
      diskPath?: string;
      reference?: DramaMediaReference;
      libraryKey?: string;
      uploadKey?: string;
      uploadState?: string;
      kind: string;
    };
    const assets = copy.state.assets as Asset[];
    const nodes = copy.state.nodes as { media?: Asset }[];
    for (const asset of [...assets, ...nodes.map((n) => n.media)]) {
      if (!asset) continue;
      const url = asset.url;
      const reference = !loading && media ? asset.reference : undefined;
      if (!loading) {
        delete asset.libraryKey;
        delete asset.uploadKey;
        delete asset.uploadState;
      }
      if (loading && url && /^(videos|images)\//.test(url)) {
        const [dir, file] = url.split("/");
        asset.diskPath = url;
        try {
          if (!urls.has(url)) {
            const sub = await folder.getDirectoryHandle(dir);
            const blob = await (await sub.getFileHandle(file)).getFile();
            if (!blob.size) throw new Error("空素材");
            const local = URL.createObjectURL(blob);
            urls.set(url, local);
            paths.set(local, url);
          }
          asset.url = urls.get(url);
          delete asset.missingLocalMedia;
        } catch {
          missing.set(url, asset.name);
          asset.url = null;
          asset.missingLocalMedia = true;
        }
      } else if (!loading && (reference || url?.startsWith("blob:"))) {
        const source = reference ? reference.type + ":" + reference.id : url!;
        if (!paths.has(source)) {
          const address = reference
            ? await media!.resolve(reference, true)
            : url!;
          const response = await fetch(address, {
            signal: AbortSignal.timeout(120000),
          });
          if (!response.ok) throw new Error("素材不可用");
          const blob = await response.blob();
          if (
            !blob.size ||
            (reference &&
              !/^(video\/|image\/|application\/octet-stream)/i.test(blob.type))
          )
            throw new Error("素材无法保存，请检查文件和访问权限");
          const dir = asset.kind === "image" ? "images" : "videos";
          const ext =
            asset.name.match(
              /\.(mp4|mov|webm|m4v|avi|mkv|png|jpe?g|webp|gif|avif)$/i,
            )?.[1] ||
            blob.type.split("/")[1]?.split(";")[0] ||
            "bin";
          const file =
            crypto.randomUUID() + "." + ext.replace(/[^a-z0-9]/gi, "");
          await write(
            await folder.getDirectoryHandle(dir, { create: true }),
            file,
            blob,
          );
          paths.set(source, dir + "/" + file);
        }
        asset.url = paths.get(source);
        delete asset.reference;
      } else if (!loading && !url && asset.missingLocalMedia)
        asset.url = asset.diskPath;
      if (!loading) delete asset.diskPath;
    }
    return copy;
  }

  async function load() {
    previous = await read(folder);
    const project = parseProject(previous);
    revision = project.revision;
    signature = JSON.stringify(project.snapshot);
    return mapMedia(project.snapshot, true);
  }

  async function save(snapshot: EditorSnapshot, force = false) {
    const copy = await mapMedia(snapshot, false);
    const next = JSON.stringify(copy);
    if (!force && next === signature) return;
    const text = JSON.stringify({
      format: "supervideo.disk.v1",
      revision: crypto.randomUUID(),
      savedAt: new Date().toISOString(),
      snapshot: copy,
    });
    const project = parseProject(text);
    await navigator.locks.request(
      "supervideo.disk." + folder.name,
      async () => {
        if (revision) {
          const current = await read(folder);
          if (current !== previous)
            throw new Error("磁盘项目已被其他窗口修改，请另存为");
          if (force || Date.now() - lastBackup >= 60000) {
            const dir = await folder.getDirectoryHandle("backups", {
              create: true,
            });
            const history = await backups();
            const file =
              history.length < 5
                ? [0, 1, 2, 3, 4]
                    .map((i) => "snapshot-" + i + ".json")
                    .find((f) => !history.some((h) => h.file === f))!
                : history.at(-1)!.file;
            await write(dir, file, previous);
            lastBackup = Date.now();
          }
        } else {
          try {
            await folder.getFileHandle(manifest);
            throw new Error("已有项目，不能覆盖");
          } catch (error) {
            if ((error as DOMException).name !== "NotFoundError") throw error;
          }
        }
        await write(folder, manifest, text);
        previous = text;
        signature = next;
        revision = project.revision;
      },
    );
  }
  async function backups() {
    const history: { file: string; date: string }[] = [];
    for (let i = 0; i < 5; i++) {
      const file = "snapshot-" + i + ".json";
      try {
        const data = parseProject(
          await read(await folder.getDirectoryHandle("backups"), file),
        );
        history.push({ file, date: data.savedAt });
      } catch {
        /* Absent or damaged backups cannot be restored. */
      }
    }
    return history.sort((a, b) => b.date.localeCompare(a.date));
  }
  async function restore(file: string, expectedDate?: string) {
    if (!/^snapshot-[0-4]\.json$/.test(file)) throw new Error("无效备份");
    const data = parseProject(
      await read(await folder.getDirectoryHandle("backups"), file),
    );
    if (expectedDate && data.savedAt !== expectedDate)
      throw new Error("备份已更新，请重新打开项目库");
    await save(data.snapshot, true);
  }
  async function reconnect(path: string, file: File) {
    if (!missing.has(path)) throw new Error("素材未缺失");
    const [dir, key] = path.split("/");
    if (!file.type.startsWith(dir === "images" ? "image/" : "video/"))
      throw new Error("素材类型不匹配");
    if (!file.size) throw new Error("不能使用空文件");
    const sub = await folder.getDirectoryHandle(dir, { create: true });
    try {
      const existing = await (await sub.getFileHandle(key)).getFile();
      if (existing.size) throw new Error("原文件已恢复，请刷新");
    } catch (error) {
      if ((error as DOMException).name !== "NotFoundError") throw error;
    }
    await write(sub, key, file);
    missing.delete(path);
  }
  return { load, save, missing, backups, restore, reconnect };
}

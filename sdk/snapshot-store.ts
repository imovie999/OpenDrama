import type { EditorSnapshot } from "./studio-types";

export interface Records {
  read<T>(key: string): Promise<T | undefined>;
  write(key: string, value: unknown): Promise<void>;
}
export const projectSnapshotKey = (ownerId: string, projectId: string) =>
  projectId === "default"
    ? `interactive-drama.v1.${ownerId}`
    : `interactive-drama.project.v1.${JSON.stringify([ownerId, projectId])}`;
export function snapshotStore(
  { read, write }: Records,
  ownerId: string,
  projectId = "default",
) {
  const snapshotKey = projectSnapshotKey(ownerId, projectId);
  let missingMedia = false;
  const mediaKeys = new Map<string, string>();
  const replaceUrls = async (
    value: unknown,
    load: boolean,
  ): Promise<unknown> => {
    if (Array.isArray(value)) {
      const items = [];
      for (const item of value) items.push(await replaceUrls(item, load));
      return items;
    }
    if (!value || typeof value !== "object") return value;
    const result: Record<string, unknown> = {};
    const hasReference = "reference" in value && Boolean(value.reference);
    for (const [key, item] of Object.entries(value)) {
      if (!load && hasReference && key === "url") {
        result[key] = null;
        continue;
      }
      if (key === "missingLocalMedia" && item === true) missingMedia = true;
      if (
        key === "url" &&
        typeof item === "string" &&
        (load ? item.startsWith("drama-local:") : item.startsWith("blob:"))
      ) {
        if (load) {
          let url = [...mediaKeys].find(([, stored]) => stored === item)?.[0];
          if (!url) {
            const blob = await read<Blob>(item);
            if (!(blob instanceof Blob)) throw new Error("本地媒体记录缺失");
            url = URL.createObjectURL(blob);
            mediaKeys.set(url, item);
          }
          result[key] = url;
        } else {
          let stored = mediaKeys.get(item);
          if (!stored) {
            let blob: Blob;
            try {
              const response = await fetch(item);
              if (!response.ok) throw new Error("本地媒体无法读取");
              blob = await response.blob();
            } catch {
              result[key] = null;
              result.missingLocalMedia = true;
              missingMedia = true;
              continue;
            }
            stored = `drama-local:${ownerId}:${crypto.randomUUID()}`;
            await write(stored, blob);
            mediaKeys.set(item, stored);
          }
          result[key] = stored;
        }
      } else result[key] = await replaceUrls(item, load);
    }
    return result;
  };
  return {
    async load() {
      const value = await read<EditorSnapshot>(snapshotKey);
      if (!value) return undefined;
      if (
        value.version !== 1 ||
        !Array.isArray(value.state?.nodes) ||
        !Array.isArray(value.state?.assets)
      )
        throw new Error("草稿格式无效");
      missingMedia = false;
      const loaded = (await replaceUrls(value, true)) as EditorSnapshot;
      return { ...loaded, missingMedia };
    },
    async save(snapshot: EditorSnapshot) {
      missingMedia = false;
      const value = await replaceUrls(snapshot, false);
      await write(snapshotKey, value);
      return missingMedia;
    },
  };
}

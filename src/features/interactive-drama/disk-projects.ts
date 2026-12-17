import { bindProjectDialog } from "./project-dialog";
import { createSaveStatus } from "./save-status";
import type {
  DramaEditor,
  StudioRuntime,
  EditorSnapshot,
} from "../../../sdk/index.js";
import { openLocalRecords, readProjects } from "./local-records";
import { diskStore, newFolder, parseProject } from "./disk-store";

export type Folder = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
};
type Recent = { id: string; folder: Folder };
const permissions = { mode: "readwrite" } as const;
const empty = (): EditorSnapshot => ({
  version: 1,
  state: { nodes: [], assets: [] },
  closed: [],
  panels: [],
  mediaPanel: null,
});

const key = "disk-recent.v1.standalone";
export function directoryPicker() {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: typeof permissions) => Promise<Folder>;
    }
  ).showDirectoryPicker;
  return picker;
}
export async function remember(folder: Folder) {
  const db = await openLocalRecords();
  const history = (await db.read<Recent[]>(key)) ?? [];
  let found: Recent | undefined;
  for (const item of history) {
    if (await folder.isSameEntry(item.folder)) {
      found = item;
      break;
    }
  }
  const entry = found ?? { id: crypto.randomUUID(), folder };
  await db.write(
    key,
    [entry, ...history.filter((item) => item.id !== entry.id)].slice(0, 10),
  );
  return entry;
}

export async function setupDiskProjects(
  runtime: StudioRuntime,
  saveCurrent: () => Promise<void>,
  browserId: () => string | undefined,
) {
  const { projectDialog: dialog, projectButton, loading } = runtime.ui;
  const $ = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
    dialog.querySelector<T>(selector)!;
  const message = $("[role=alert]");
  const url = new URL(window.location.href);
  const id = url.searchParams.get("disk");

  const picker = directoryPicker();
  let store: ReturnType<typeof diskStore> | undefined;
  let editor: DramaEditor | undefined;
  let current: Recent | undefined;
  let busy = false;
  let leaving = false;
  let dirty = false;
  let timer = 0;
  let queue = Promise.resolve();

  let connection: ReturnType<typeof openLocalRecords> | undefined;
  const records = () => (connection ??= openLocalRecords());
  const supported = !!picker && !!navigator.locks;
  const { form, input, disk } = bindProjectDialog(dialog, {
    supported,
    disk: !!id,
  });
  $("#disk-projects").hidden = false;
  $("[data-source]").textContent = "浏览器项目";
  $("[data-open]").disabled = !supported;
  function navigate(next?: string) {
    leaving = true;
    url.searchParams.delete("work");
    if (next) url.searchParams.set("disk", next);
    else url.searchParams.delete("disk");
    window.location.assign(url.href);
  }
  async function task(action: () => Promise<void>) {
    if (busy || leaving) return;
    busy = true;
    dialog.inert = true;
    message.textContent = "正在处理…";
    try {
      await action();
      message.textContent = "";
    } catch (error) {
      const code = (error as DOMException).name;
      message.textContent =
        code === "AbortError"
          ? ""
          : code === "NotAllowedError"
            ? "未获得文件夹读写权限，请重新授权。"
            : code === "NotFoundError"
              ? "未找到项目或文件夹，请重新选择包含 project.json 的目录。"
              : error instanceof Error &&
                  error.name === "Error" &&
                  /^[\u4e00-\u9fff]/.test(error.message)
                ? error.message
                : "无法读写项目，请检查格式、权限和磁盘空间。";
    } finally {
      dialog.inert = leaving;
      busy = false;
    }
  }
  async function save() {
    if (!store || !editor) return saveCurrent();
    clearTimeout(timer);
    queue = queue
      .catch(() => {})
      .then(async () => {
        if (!store || !editor || leaving) return;
        const snapshot = editor.getSnapshot();
        dirty = true;
        status.update("正在写入磁盘…", "pending");
        try {
          await store.save(snapshot);
          dirty =
            JSON.stringify(snapshot) !== JSON.stringify(editor.getSnapshot());
          if (dirty) status.update("等待保存", "pending");
          else if (store.missing.size)
            status.update("素材缺失，点击重连", "warning");
          else status.update("已保存到磁盘");
        } catch (error) {
          status.update(
            error instanceof Error && error.message.includes("其他窗口")
              ? "磁盘项目已变更 · 请另存为"
              : "磁盘保存失败 · 点击重试或另存为",
            "warning",
          );
          throw error;
        }
      });
    return queue;
  }
  async function openFolder(folder: Folder) {
    if ((await folder.requestPermission(permissions)) !== "granted")
      throw new Error("请允许访问项目文件夹");
    const file = await (await folder.getFileHandle("project.json")).getFile();
    parseProject(await file.text());
    await save();
    const entry = await remember(folder);
    navigate(entry.id);
  }
  async function createDisk(title: string) {
    const parent = await picker!.call(window, permissions);
    await save();
    const folder = (await newFolder(parent, title)) as Folder;
    await diskStore(folder).save(empty());
    navigate((await remember(folder)).id);
  }
  async function openBrowser(project: string, name?: string) {
    try {
      await save();
    } catch {
      throw new Error("保存失败，未切换项目");
    }
    const db = await records();
    if (name) {
      const projects = await readProjects(db);
      await db.write("catalog", [...projects, { id: project, name }]);
    }
    await db.write("active", project);
    url.searchParams.set("project", project);
    navigate();
  }
  function projectRow(
    name: string,
    active: boolean,
    action: () => Promise<void>,
  ) {
    const button = row(name, action);
    button.disabled = active;
    const state = document.createElement("span");
    state.textContent = active ? "当前" : "打开";
    button.append(state);
    return button;
  }
  async function refreshBrowser() {
    const list = $("ul");
    list.textContent = "正在读取项目…";
    const projects = await readProjects(await records());
    list.replaceChildren();
    for (const p of projects) {
      const li = document.createElement("li");
      li.append(
        projectRow(p.name, p.id === browserId(), () => openBrowser(p.id)),
      );
      list.append(li);
    }
    if (!projects.length) list.textContent = "暂无浏览器项目";
  }
  function row(label: string, action: () => Promise<void>) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = () => void task(action);
    return button;
  }
  async function refreshDisk() {
    const list = $("[data-recent]");
    list.replaceChildren();
    $("[data-history]").hidden = !store;
    if (!supported) {
      list.textContent =
        "请通过 HTTPS 或 localhost，在桌面版 Chrome 或 Edge 打开磁盘项目。";
      return;
    }
    list.textContent = "正在读取最近项目…";
    const db = await records();
    const recent = (await db.read<Recent[]>(key)) ?? [];
    list.replaceChildren();
    if (!recent.length) list.textContent = "尚未打开过磁盘项目";
    for (const item of recent) {
      const active = item.id === current?.id;
      list.append(
        projectRow(item.folder.name, active, () => openFolder(item.folder)),
      );
    }
    if (!store) return;
    const missing = $("[data-missing]");
    missing.replaceChildren();
    for (const [path, name] of store.missing) {
      const button = row("重连素材 · " + name, async () => {
        const choose = document.createElement("input");
        choose.type = "file";
        choose.accept = path.startsWith("images/") ? "image/*" : "video/*";
        choose.onchange = () =>
          void task(async () => {
            const file = choose.files?.[0];
            if (!file) return;
            await save();
            await store!.reconnect(path, file);
            navigate(id!);
          });
        choose.click();
      });
      missing.append(button);
    }
    const backups = $("[data-history] div");
    backups.textContent = "暂无备份";
    const history = await store.backups().catch(() => {
      backups.textContent = "无法读取历史备份，请检查文件夹权限。";
      return [];
    });
    if (history.length) backups.replaceChildren();
    for (const item of history)
      backups.append(
        row("恢复 · " + new Date(item.date).toLocaleString(), async () => {
          if (!window.confirm("恢复该版本？当前版本将保留为备份。")) return;
          await save();
          await store!.restore(item.file, item.date);
          navigate(id!);
        }),
      );
  }
  const manage = () => {
    if (dialog.open || busy) return;
    message.textContent = "";
    dialog.showModal();
    void refreshBrowser().catch(() => {
      $("ul").textContent = "读取项目失败，请检查浏览器存储权限。";
    });
    void refreshDisk().catch(() => {
      $("[data-recent]").textContent = "读取磁盘项目失败，请重新打开文件夹。";
    });
  };
  $("[data-open]").onclick = () =>
    void task(async () => openFolder(await picker!.call(window, permissions)));
  form.onsubmit = (event) => {
    event.preventDefault();
    if (input.value.length > input.maxLength) {
      message.textContent = "浏览器项目名称最多 40 个字符。";
      return;
    }
    const name = input.value;
    void task(() =>
      disk.checked ? createDisk(name) : openBrowser(crypto.randomUUID(), name),
    );
  };
  dialog.addEventListener("cancel", (event) => {
    if (busy || (id && !editor)) event.preventDefault();
  });
  projectButton.hidden = false;
  projectButton.onclick = manage;
  $("[data-close]").onclick = () => {
    if (!id || editor) dialog.close();
    else navigate();
  };
  if (!id) return false;
  if (id === "choose") {
    loading.remove();
    manage();
    return true;
  }
  try {
    if (!supported) throw new Error();
    const db = await records();
    current = (await db.read<Recent[]>(key))?.find((item) => item.id === id);
    if (
      !current ||
      (await current.folder.queryPermission(permissions)) !== "granted"
    )
      throw new Error();
    const source = diskStore(current.folder);
    const snapshot = await source.load();
    editor = runtime.mount({ snapshot, project: "disk-" + id });
    if (!editor) throw new Error();
    store = source;
  } catch {
    current = undefined;
    loading.remove();
    manage();
    if (supported)
      message.textContent = "请点击最近项目重新授权，或选择有效的项目文件夹。";
    return true;
  }
  const saveButton = document.getElementById(
    "btn-disk-save",
  ) as HTMLButtonElement;
  saveButton.hidden = false;
  const manualSave = async () => {
    try {
      if (
        (await current!.folder.requestPermission(permissions)) !== "granted"
      ) {
        status.update("请授权后再保存，或另存为新项目", "warning");
        return;
      }
      await save();
    } catch {
      manage();
    }
  };
  saveButton.onclick = () => void manualSave();
  const status = createSaveStatus(current.folder.name);
  document.title = current.folder.name + " · SuperVideo";
  status.update(
    store.missing.size ? "素材缺失，点击重连" : "本地磁盘",
    store.missing.size ? "warning" : "saved",
  );
  const flush = () => {
    if (dirty) void save().catch(() => {});
  };
  status.button.onclick = () => {
    if (dirty) void manualSave();
    else manage();
  };
  editor.flushPersistence = save;
  window.addEventListener("drama-change", () => {
    dirty = true;
    status.update("等待写入磁盘…", "pending");
    clearTimeout(timer);
    timer = window.setTimeout(flush, 350);
  });
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        !dialog.open &&
        !event.shiftKey &&
        !event.defaultPrevented &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        if (!event.repeat) saveButton.click();
      }
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });
  window.addEventListener("beforeunload", (event) => {
    if (dirty && !leaving) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  return true;
}

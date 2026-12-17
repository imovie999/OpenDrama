import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { StudioStart } from "./studio-start";
import { bindProjectDialog } from "./project-dialog";
import { createSaveStatus } from "./save-status";
import { bindSaveAs } from "./save-as";
import { setupDiskProjects } from "./disk-projects";
import Hls from "hls.js";
import template from "./editor.html?raw";
import type { StudioRuntime } from "../../../sdk/index.js";
import "@/studio.css";
import "./editor.css";
import "./select-adapter";
import { initializeEditor } from "./editor.js";
import { openLocalRecords, readProjects } from "./local-records";
import { snapshotStore } from "../../../sdk/snapshot-store";
import { exposeStudio } from "./studio-bridge";
import { bindTheme } from "./theme";

Object.assign(window, { Hls });
const loading = document.querySelector<HTMLElement>(".initial-loading")!;
const element = (id: string) => document.getElementById(id)!;
document.body.insertAdjacentHTML("beforeend", template);
// The SDK reads the brand and menu immediately during initialization.
const startRoot = createRoot(document.querySelector(".studio-toolbar .studio-start")!);
flushSync(() => startRoot.render(createElement(StudioStart)));
bindTheme(element("btn-theme"));
const hosted =
  window.parent !== window &&
  new URLSearchParams(location.search).get("hosted") === "1";
let mounted = false;

const runtime: StudioRuntime = {
  document,
  ui: {
    loading,
    brand: element("studio-brand"),
    toolbar: document.querySelector<HTMLElement>("header > div")!,
    workspace: element("workspace"),
    libraryButton: element("btn-work-library"),
    projectButton: element("project-manager"),
    projectDialog: element("project-folders") as HTMLDialogElement,
    modals: ["export-modal", "stage-modal", "player-modal"]
      .map(element)
      .filter(Boolean),
  },
  mount({ snapshot, media, story, shares, library, project } = {}) {
    if (mounted) throw new Error("Studio already initialized");
    mounted = true;
    element("btn-work-library").hidden = !library;
    if (!shares) {
      element("export-share-url-input").closest("section")!.hidden = true;
      element("export-heading").textContent = "导出独立网页";
      element("export-summary").textContent =
        "下载 HTML 播放页或 JSON 剧情蓝图";
      element("export-notice").textContent =
        "本地素材请按原文件名放在导出文件旁的 videos 文件夹中。";
    }
    const editor = initializeEditor(snapshot, media, story, shares);
    loading.remove();
    if (editor) {
      bindSaveAs(editor, media);
      exposeStudio(editor, project);
    }
    return editor;
  },
};
async function openStudio() {
  const browser: { id?: string; editor?: ReturnType<StudioRuntime["mount"]> } =
    {};
  if (
    await setupDiskProjects(
      runtime,
      async () => browser.editor?.flushPersistence?.(),
      () => browser.id,
    )
  )
    return;
  const records = await openLocalRecords();
  const projects = await readProjects(records);
  const id =
    new URLSearchParams(location.search).get("project") ||
    (await records.read<string>("active")) ||
    "default";
  browser.id = id;
  const current = projects.find((p) => p.id === id);
  if (!current) throw new Error("项目不存在");
  const store = snapshotStore(records, "local", id);
  const saved = await store.load();
  const empty = {
    version: 1 as const,
    state: { nodes: [], assets: [] },
    closed: [],
    panels: [],
    mediaPanel: null,
  };
  const editor = runtime.mount({
    snapshot: saved ?? (id === "default" ? undefined : empty),
    project: id,
  });
  if (!editor) return;
  document.title = current.name + " · OpenDrama Studio";
  const status = createSaveStatus(current.name);
  let queue = Promise.resolve();
  let timer: number | undefined;
  function save() {
    clearTimeout(timer);
    queue = queue
      .catch(() => {})
      .then(async () => {
        status.update("正在保存…", "pending");
        try {
          const missing = await store.save(editor!.getSnapshot());
          status.update(
            missing ? "部分素材需重绑" : "已保存到本机",
            missing ? "warning" : "saved",
          );
        } catch (error) {
          status.update("本机保存失败，点击重试或导出 JSON", "warning");
          throw error;
        }
      });
    return queue;
  }
  const flush = () => void save().catch(() => {});
  status.button.onclick = flush;
  editor.flushPersistence = save;
  browser.editor = editor;
  window.addEventListener("drama-change", () => {
    clearTimeout(timer);
    timer = window.setTimeout(flush, 300);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });
  window.addEventListener("pagehide", flush);
  flush();
}
if (hosted) {
  // The host binds its own submit handler after mounting the editor.
  bindProjectDialog(runtime.ui.projectDialog);
  const link = document.createElement("a");
  link.href = new URL("index.html?disk=choose", location.href).href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className =
    "mt-4 block rounded-md border border-blue-200 px-3 py-2 text-center text-sm text-blue-600 hover:bg-blue-50";
  link.textContent = "本地磁盘项目 ↗";
  link.title = "在新标签页打开独立互动剧编辑器";
  runtime.ui.projectDialog.querySelector("[data-library]")!.append(link);
  Object.assign(window, { openDramaStudio: runtime });
} else
  openStudio().catch(() => {
    loading.textContent =
      "无法打开本地项目。请检查浏览器存储权限或返回默认项目，原草稿未被覆盖。";
    const link = document.createElement("a");
    link.href = "?project=default";
    link.textContent = "打开默认项目";
    loading.append(link);
  });

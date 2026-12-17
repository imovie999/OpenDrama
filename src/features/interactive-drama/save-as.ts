import type {
  DramaEditor,
  DramaMediaServices,
} from "../../../sdk/studio-types";
import { directoryPicker, remember, type Folder } from "./disk-projects";
import { diskStore, newFolder } from "./disk-store";

export function bindSaveAs(editor: DramaEditor, media?: DramaMediaServices) {
  const trigger = document.getElementById("btn-save-as") as HTMLButtonElement;
  const dialog = document.getElementById("save-as") as HTMLDialogElement;
  const form = dialog.querySelector("form")!;
  const title = form.querySelector("input")!;
  const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const close = form.querySelector<HTMLButtonElement>('[type="button"]')!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const link = form.querySelector("a")!;
  const picker = directoryPicker();
  let busy = false;
  trigger.hidden = false;
  trigger.onclick = () => {
    if (busy || dialog.open) return;
    const project = document
      .getElementById("project-manager")
      ?.title.replace(/^项目管理 · /, "");
    title.value = (
      (project && project !== "项目管理" ? project : "互动剧") + " 副本"
    ).slice(0, 60);
    save.disabled = !picker || !navigator.locks;
    status.textContent = save.disabled
      ? "请通过 HTTPS 或 localhost 使用桌面版 Chrome 或 Edge。"
      : "";
    close.textContent = "取消";
    save.hidden = false;
    link.hidden = true;
    title.disabled = false;
    dialog.showModal();
    title.select();
  };
  close.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (busy) event.preventDefault();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || save.hidden || !picker) return;
    const name = title.value.trim();
    if (!name) {
      status.textContent = "请输入项目名称";
      return;
    }
    busy = true;
    title.disabled = save.disabled = close.disabled = true;
    let created = false;
    try {
      const parent = await picker.call(window, { mode: "readwrite" });
      const snapshot = editor.getSnapshot();
      const assets = [
        ...(snapshot.state.assets as unknown[]),
        ...(snapshot.state.nodes as { media?: unknown }[]).map((n) => n.media),
      ];
      if (
        snapshot.missingMedia ||
        assets.some(
          (item) =>
            item &&
            typeof item === "object" &&
            "missingLocalMedia" in item &&
            item.missingLocalMedia,
        )
      ) {
        throw new Error("请先重连缺失的素材");
      }
      const folder = await newFolder(parent, name);
      created = true;
      status.textContent = "正在复制素材并写入项目…";
      await diskStore(folder, media).save(snapshot);
      save.hidden = true;
      close.textContent = "完成";
      status.textContent = "已保存到 " + folder.name + "/project.json";
      const entry = await remember(folder as Folder).catch(() => null);
      if (entry) {
        const url = new URL("index.html", location.href);
        url.searchParams.set("disk", entry.id);
        link.href = url.href;
        link.hidden = false;
      }
    } catch (error) {
      const code = (error as DOMException).name;
      status.textContent =
        code === "AbortError" && !created
          ? ""
          : code === "NotAllowedError"
            ? "请允许文件夹读写权限。"
            : created
              ? "未完成保存，请检查素材访问权限和磁盘空间。已写入的文件会保留，请换一个文件夹名称重试。"
              : error instanceof Error && error.name === "Error"
                ? error.message
                : "无法新建文件夹，请检查名称和权限。";
    } finally {
      busy = false;
      close.disabled = save.disabled = false;
      title.disabled = save.hidden;
    }
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "s" ||
        event.isComposing ||
        document.querySelector(
          "dialog[open], :is(#stage-modal,#player-modal,#export-modal):not(.hidden)",
        )
      )
        return;
      event.preventDefault();
      if (!event.repeat) trigger.click();
    },
    true,
  );
}

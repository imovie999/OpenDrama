import type { DramaEditor } from "../../../sdk/studio-types";

const channel = "opendrama/v1";

// Same-origin by design. Hosts on another site must self-host the static build.
export function exposeStudio(editor: DramaEditor, project?: string) {
  if (window.parent === window) return () => {};
  const origin = location.origin;
  const send = (data: object) =>
    window.parent.postMessage({ channel, ...data }, origin);
  const ready = () => send({ type: "ready", project });
  const receive = async (e: MessageEvent) => {
    if (
      e.origin !== origin ||
      e.source !== window.parent ||
      e.data?.channel !== channel
    )
      return;
    const { id, type, file } = e.data;
    if (type === "ping") return ready();
    if (typeof id !== "string" || id.length > 64) return;
    try {
      if (type === "preview") editor.preview();
      else if (
        type === "import" &&
        file instanceof File &&
        /^(video|image)\//.test(file.type)
      ) {
        editor.importWork(file, "file:" + id);
      } else throw new Error("Unsupported command");
      send({ type: "result", id, ok: true });
    } catch {
      send({ type: "result", id, ok: false });
    }
  };
  window.addEventListener("message", receive);
  ready();
  return () => window.removeEventListener("message", receive);
}

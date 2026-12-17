// Only trusted, build-time plugins run in the editor and exported HTML.
export const interactionPlugins = new Map();
export function registerInteraction(plugin) {
  if (
    !/^[a-z][a-z0-9-]*$/.test(plugin.id) ||
    interactionPlugins.has(plugin.id) ||
    typeof plugin.mount !== "function"
  )
    throw new Error("Invalid interaction plugin");
  interactionPlugins.set(plugin.id, plugin);
}
const activityNotes = new WeakMap();
function textActivity({
  kind,
  c,
  name,
  help,
  status,
  area,
  element,
  action,
  success,
  retry,
}) {
  const note = kind === "note";
  status.textContent =
    c.prompt || (note ? help : "输入三个连续数字，从 1 开始");
  const field = element(
    area,
    note ? "textarea" : "input",
    "",
    "width:65%;max-height:70%;padding:6px;color:#112;border-radius:6px;background:white;user-select:text;touch-action:auto",
  );
  field.maxLength = note ? 500 : 60;
  field.setAttribute("aria-label", name);
  field.onkeydown = (e) => e.stopPropagation();
  if (note) field.value = activityNotes.get(c) || "";
  action(note ? "记录" : "解锁", () => {
    const value = field.value.trim();
    if (!value) {
      status.textContent = "请先输入内容";
      return;
    }
    if (note) activityNotes.set(c, value);
    else if (value !== (c.code || "123")) return retry("密码错误");
    success();
  });
  field.focus();
}

registerInteraction({
  id: "note",
  icon: "▤",
  name: "记录文本",
  help: "写下笔记，可在本次页面内回看",
  mount: textActivity,
});
registerInteraction({
  id: "lock",
  icon: "⚿",
  name: "密码解锁",
  help: "根据提示输入密码",
  settings({ input, c, set }) {
    input(
      "剧情密码（请勿使用真实密码）",
      "text",
      c.code || "123",
      (v) => set("code", v.trim() || "123"),
      { maxLength: 60 },
    );
  },
  mount: textActivity,
});

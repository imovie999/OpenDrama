export function createSaveStatus(name: string) {
  const button = document.createElement("button");
  button.id = "drama-save-status";
  button.type = "button";
  button.setAttribute("aria-live", "polite");
  const title = document.createElement("span");
  title.className = "project-title";
  title.textContent = name;
  const symbol = document.createElement("span");
  symbol.className = "save-symbol";
  symbol.setAttribute("aria-hidden", "true");
  const message = document.createElement("span");
  message.className = "save-message";
  button.append(title, symbol, message);
  document.getElementById("save-slot")!.append(button);
  function update(
    text: string,
    state: "saved" | "pending" | "warning" = "saved",
  ) {
    button.dataset.state = state;
    symbol.textContent =
      state === "warning" ? "⚠" : state === "pending" ? "…" : "✓";
    message.textContent = text;
    button.title = name + " · " + text;
    button.setAttribute("aria-label", button.title);
  }
  return { button, update };
}

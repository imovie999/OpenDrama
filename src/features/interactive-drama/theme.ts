export function bindTheme(button: HTMLElement) {
  const root = document.documentElement;
  function updateButton(dark: boolean) {
    button.setAttribute("aria-pressed", String(dark));
    button.title = dark ? "切换到浅色主题" : "切换到暗色主题";
  }

  updateButton(root.classList.contains("dark"));
  button.addEventListener("click", () => {
    const dark = root.classList.toggle("dark");
    updateButton(dark);
    try {
      localStorage.setItem("opendrama.theme", dark ? "dark" : "light");
    } catch {
      // Keep the current theme even when storage is blocked or full.
    }
  });
}

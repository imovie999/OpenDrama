import { afterEach, expect, it, vi } from "vitest";
import { bindTheme } from "./theme";
import template from "./editor.html?raw";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.classList.remove("dark");
  localStorage.removeItem("opendrama.theme");
});

it("toggles the studio theme and saves each choice", () => {
  const editor = document.createElement("template");
  editor.innerHTML = template;
  expect(editor.content.querySelectorAll("#btn-theme")).toHaveLength(1);
  const button = editor.content.querySelector<HTMLButtonElement>(
    ".studio-toolbar .studio-end #btn-theme",
  )!;
  expect(button.querySelector("svg")).toBeTruthy();
  bindTheme(button);
  expect(button.getAttribute("aria-pressed")).toBe("false");
  button.click();
  expect(document.documentElement).toHaveClass("dark");
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(localStorage.getItem("opendrama.theme")).toBe("dark");
  button.click();
  expect(document.documentElement).not.toHaveClass("dark");
  expect(localStorage.getItem("opendrama.theme")).toBe("light");
});

it("reflects the restored theme and stays usable when storage is blocked", () => {
  document.documentElement.classList.add("dark");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Storage blocked", "SecurityError");
  });
  const button = document.createElement("button");
  bindTheme(button);
  expect(button.title).toBe("切换到浅色主题");
  button.click();
  expect(document.documentElement).not.toHaveClass("dark");
  expect(button.title).toBe("切换到暗色主题");
});

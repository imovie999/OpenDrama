import { afterEach, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import type { StudioRuntime } from "../../../sdk";
import { bindProjectDialog, defaultProjectName } from "./project-dialog";
import { setupDiskProjects } from "./disk-projects";
import template from "./editor.html?raw";

function setup() {
  document.body.innerHTML = template;
  const dialog = document.querySelector<HTMLDialogElement>("#project-folders")!;
  // jsdom does not implement the modal dialog methods.
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new Event("close"));
  };
  const trigger = document.getElementById("project-new")!;
  const projectButton = document.getElementById("project-manager")!;
  const runtime = {
    ui: { projectDialog: dialog, projectButton },
  } as StudioRuntime;
  return { dialog, trigger, projectButton, runtime };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("uses local time at confirmation, trims custom names and keeps the hosted form binding", () => {
  const { dialog, trigger } = setup();
  const { form, input } = bindProjectDialog(dialog);
  const submit = vi.fn();
  form.onsubmit = (event) => {
    event.preventDefault();
    submit(input.value);
  };
  trigger.click();
  expect(input).toHaveFocus();
  expect(dialog.querySelector("[data-library]")).not.toBeVisible();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
  input.value = "   ";
  form.requestSubmit();
  expect(submit).toHaveBeenCalledWith("新建 2026-01-02 03-04-05");
  expect(defaultProjectName()).not.toMatch(/[\\/:*?"<>|]/);
  input.value = "  第三幕  ";
  form.requestSubmit();
  expect(submit).toHaveBeenLastCalledWith("第三幕");
});

it("keeps browser projects available without disk access and resets cancelled creation", async () => {
  const { dialog, trigger, projectButton, runtime } = setup();
  const save = vi.fn();
  vi.stubGlobal("showDirectoryPicker", undefined);
  await setupDiskProjects(runtime, save, () => "default");
  trigger.click();
  expect(dialog.querySelector('[value="disk"]')).toBeDisabled();
  dialog.querySelector<HTMLInputElement>("#project-name")!.value = "取消的项目";
  dialog.querySelector<HTMLButtonElement>("[data-cancel]")!.click();
  await waitFor(() =>
    expect(dialog.querySelector("form")).toHaveAttribute("hidden"),
  );
  projectButton.click();
  expect(dialog.querySelector("ul")).toHaveTextContent("正在读取");
  await waitFor(() => expect(dialog.querySelector("ul button")).toBeDisabled());
  expect(dialog.querySelector("[data-open]")).toBeDisabled();
  expect(dialog.querySelector("form")).not.toBeVisible();
  expect(save).not.toHaveBeenCalled();
});

it("shows both sources and blocks duplicate submissions while saving", async () => {
  const { dialog, trigger, projectButton, runtime } = setup();
  vi.stubGlobal(
    "showDirectoryPicker",
    vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError")),
  );
  vi.stubGlobal("navigator", { locks: {} });
  const save = vi.fn().mockRejectedValue(new Error("full"));
  await setupDiskProjects(runtime, save, () => "default");
  projectButton.click();
  await waitFor(() =>
    expect(dialog.querySelector("[data-recent]")).toHaveTextContent("尚未打开"),
  );
  expect(dialog.querySelector("ul")).toHaveTextContent("示例项目");
  dialog.querySelector<HTMLButtonElement>("[data-open]")!.click();
  await waitFor(() =>
    expect(dialog.querySelector("[role=alert]")).toHaveTextContent("权限"),
  );
  dialog.close();
  trigger.click();
  const form = dialog.querySelector("form")!;
  form.requestSubmit();
  form.requestSubmit();
  await waitFor(() =>
    expect(dialog.querySelector("[role=alert]")).toHaveTextContent("保存失败"),
  );
  expect(save).toHaveBeenCalledOnce();
  expect(dialog.open).toBe(true);
  expect(dialog.inert).toBe(false);
});

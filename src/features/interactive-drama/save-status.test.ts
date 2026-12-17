import { expect, it, vi } from "vitest";
import { createSaveStatus } from "./save-status";

it("keeps project context and the retry action through save state changes", () => {
  document.body.innerHTML = '<span id="save-slot"></span>';
  const { button, update } = createSaveStatus("项目 <A>");
  const retry = vi.fn();
  button.onclick = retry;
  update("正在保存…", "pending");
  expect(button.dataset.state).toBe("pending");
  update("保存失败，点击重试", "warning");
  expect(button).toHaveAccessibleName("项目 <A> · 保存失败，点击重试");
  expect(button.dataset.state).toBe("warning");
  button.click();
  expect(retry).toHaveBeenCalledOnce();
  update("已保存到本机");
  expect(button.dataset.state).toBe("saved");
  expect(button.title).toBe("项目 <A> · 已保存到本机");
});

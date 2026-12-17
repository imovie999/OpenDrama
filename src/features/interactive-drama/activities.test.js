import { afterEach, expect, it, vi } from "vitest";
import { activities } from "./activities.js";
import { bindGesture } from "./gesture.js";
import { editInteractions } from "./interaction-editor.js";

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

function mount(gesture, config = {}) {
  vi.useFakeTimers();
  const button = document.body.appendChild(document.createElement("button"));
  const done = vi.fn(),
    fail = vi.fn();
  button.onclick = done;
  bindGesture(button, { gesture, ...config }, null, fail);
  return { button, done, fail };
}

it.each(Object.keys(activities()))("adds and edits %s", (gesture) => {
  const panel = document.body.appendChild(document.createElement("section"));
  const add = vi.fn();
  const editor = editInteractions(panel, vi.fn(), add, vi.fn());
  editor.update({ choices: [] }, null);
  const title = activities()[gesture][0];
  const tile = Array.from(
    panel.querySelectorAll(".interaction-palette button"),
  ).find((el) => el.textContent.endsWith(title));
  tile.click();
  expect(add).toHaveBeenCalledWith(gesture, title);
  editor.update({ choices: [{ gesture, id: "id", label: title }] }, "id");
  expect(panel.querySelector("h3").textContent).toContain(title);
});

it("retries an incorrect answer without advancing", () => {
  const { button, done } = mount("quiz", { answers: "A|B|C", correctIndex: 1 });
  button.click();
  document.querySelector(".drama-activity button").click();
  expect(done).not.toHaveBeenCalled();
  button.click();
  document.querySelectorAll(".drama-activity button")[1].click();
  expect(done).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(5000);
  expect(done).toHaveBeenCalledOnce();
});

it("times out once and uses the failure branch", () => {
  const { button, fail, done } = mount("points", {
    timeLimit: 2,
    failTarget: "lost",
  });
  button.click();
  vi.advanceTimersByTime(3000);
  expect(fail).toHaveBeenCalledExactlyOnceWith("lost");
  expect(done).not.toHaveBeenCalled();
});

it("automatically completes after the configured delay", async () => {
  const { done } = mount("auto", { periodMs: 1500 });
  await Promise.resolve();
  vi.advanceTimersByTime(1499);
  expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(done).toHaveBeenCalledOnce();
});

it("does not advance after leaving the scene", async () => {
  const { button, done } = mount("auto");
  await Promise.resolve();
  button.remove();
  vi.advanceTimersByTime(3000);
  expect(done).not.toHaveBeenCalled();
  expect(document.querySelector(".drama-activity")).toBeNull();
});

it("charges directly on the fishing marker and finishes once before release", () => {
  const { button, done } = mount("fishing", { periodMs: 1500 });
  const pointer = { button: 0, pointerId: 1 };
  button.click();
  expect(document.querySelector(".drama-activity")).toBeNull();
  button.onpointerdown(pointer);
  vi.advanceTimersByTime(750);
  expect(Number(button.style.getPropertyValue("--charge-offset"))).toBeCloseTo(50, -1);
  button.onpointerup(pointer);
  expect(button.style.getPropertyValue("--charge-offset")).toBe("");
  button.onpointerdown(pointer);
  vi.advanceTimersByTime(1499);
  expect(done).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(done).toHaveBeenCalledOnce();
  button.onpointerup(pointer);
  button.click();
  expect(done).toHaveBeenCalledOnce();
});

it("cancels a fishing press and supports keyboard retry", () => {
  const { button, done } = mount("fishing");
  button.onpointerdown({button:0,pointerId:3});
  button.onpointercancel({pointerId:3});
  vi.advanceTimersByTime(2100);
  expect(done).not.toHaveBeenCalled();
  button.dispatchEvent(new KeyboardEvent("keydown",{key:" "}));
  vi.advanceTimersByTime(2000);
  expect(done).toHaveBeenCalledOnce();
});

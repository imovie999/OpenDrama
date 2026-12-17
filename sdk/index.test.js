import { afterEach, expect, it, vi } from "vitest";
import { createStudio } from "./index.js";

afterEach(() => document.body.replaceChildren());

it("uses one standard entry for a trusted host and a standalone embed", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const plain = createStudio({ container, src: "/studio/index.html" });
  expect(container.querySelector("iframe").src).not.toContain("hosted");
  plain.destroy();
  const adapter = vi.fn();
  const studio = createStudio({
    container,
    src: "/studio/index.html",
    adapter,
  });
  const frame = container.querySelector("iframe");
  expect(frame.src).toContain("/studio/index.html?hosted=1");
  const runtime = { document: frame.contentDocument, mount: vi.fn() };
  frame.contentWindow.openDramaStudio = runtime;
  await frame.onload();
  expect(adapter).toHaveBeenCalledWith(runtime);
  studio.destroy();
  expect(container.children.length).toBe(0);
});
it("rejects foreign origins and reports a missing host runtime", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  expect(() =>
    createStudio({ container, src: "https://other.invalid/" }),
  ).toThrow();
  const onError = vi.fn();
  const studio = createStudio({
    container,
    src: "/index.html",
    adapter: vi.fn(),
    onError,
  });
  await container.querySelector("iframe").onload();
  expect(onError).toHaveBeenCalledOnce();
  studio.destroy();
});

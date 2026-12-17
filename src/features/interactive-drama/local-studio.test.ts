import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { openLocalRecords } from "./local-records";
import { snapshotStore } from "../../../sdk/snapshot-store";
import { exposeStudio } from "./studio-bridge";
import type { DramaEditor } from "../../../sdk/studio-types";

it("persists local projects without mixing their data", async () => {
  const db = await openLocalRecords();
  const store = snapshotStore(db, "local", "a");
  const snapshot = {
    version: 1 as const,
    state: { nodes: [{ title: "片段" }], assets: [] },
    closed: [],
    panels: [],
    mediaPanel: null,
  };
  await store.save(snapshot);
  expect(
    await snapshotStore(await openLocalRecords(), "local", "a").load(),
  ).toMatchObject(snapshot);
  expect(await snapshotStore(db, "local", "b").load()).toBeUndefined();
});
it("accepts commands only from the same-origin parent and stops after disposal", () => {
  const parent = { postMessage: vi.fn() };
  vi.stubGlobal("parent", parent);
  try {
    const preview = vi.fn();
    const dispose = exposeStudio({ preview } as unknown as DramaEditor);
    function send(origin: string, source: unknown) {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin,
          source: source as Window,
          data: { channel: "opendrama/v1", type: "preview", id: "test" },
        }),
      );
    }
    send("https://other.invalid", parent);
    send(location.origin, window);
    expect(preview).not.toHaveBeenCalled();
    send(location.origin, parent);
    expect(preview).toHaveBeenCalledOnce();
    dispose();
    send(location.origin, parent);
    expect(preview).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

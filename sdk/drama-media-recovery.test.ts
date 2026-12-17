import { expect, it } from "vitest"
import {
  referenceFromLibraryKey,
  repairLibraryReferences,
} from "./drama-media-recovery"
it("recovers explicit legacy work IDs onto assets and their bound nodes", () => {
  const snapshot = {
    state: {
      assets: [
        { id: "asset-one", libraryKey: "remote:original-media", url: null },
      ],
      nodes: [
        { id: "node-one", media: { id: "asset-one", url: "blob:expired" } },
      ],
    },
  }
  const result = repairLibraryReferences(snapshot)
  expect(result.state.assets[0]).toMatchObject({
    reference: { type: "media", id: "original-media" },
  })
  expect(result.state.nodes[0].media).toMatchObject({
    reference: { type: "media", id: "original-media" },
  })
  expect(snapshot.state.nodes[0].media).not.toHaveProperty("reference")
})
it("never guesses private ownership from a filename or a local merge ID", () => {
  expect(referenceFromLibraryKey("local:merge-one")).toBeUndefined()
  expect(referenceFromLibraryKey("remote:")).toBeUndefined()
  const snapshot = {
    state: {
      assets: [{ id: "one", name: "same.mp4", libraryKey: "remote:owned" }],
      nodes: [
        { media: { id: "other", name: "same.mp4", url: "./videos/same.mp4" } },
      ],
    },
  }
  expect(
    repairLibraryReferences(snapshot).state.nodes[0].media
  ).not.toHaveProperty("reference")
})

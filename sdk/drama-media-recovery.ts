import type { DramaMediaReference } from "./studio-types"
export function referenceFromLibraryKey(
  value: unknown
): DramaMediaReference | undefined {
  return typeof value === "string" &&
    value.startsWith("remote:") &&
    value.length > 7
    ? { type: "media", id: value.slice(7) }
    : undefined
}
/** Recover only explicit source identifiers; filenames never prove ownership. */
export function repairLibraryReferences<T>(snapshot: T): T {
  if (!snapshot || typeof snapshot !== "object" || !("state" in snapshot))
    return snapshot
  const state = snapshot.state as Record<string, unknown>
  if (!state || !Array.isArray(state.assets) || !Array.isArray(state.nodes))
    return snapshot
  const assets: Record<string, unknown>[] = state.assets.map(
    (asset: Record<string, unknown>) => ({
      ...asset,
      reference: asset.reference || referenceFromLibraryKey(asset.libraryKey),
    })
  )
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const nodes = state.nodes.map((node: Record<string, unknown>) => {
    const media = node.media as Record<string, unknown> | null
    if (!media) return node
    const source = byId.get(media.id)
    const reference =
      media.reference ||
      source?.reference ||
      referenceFromLibraryKey(media.libraryKey)
    return reference ? { ...node, media: { ...media, reference } } : node
  })
  return { ...snapshot, state: { ...state, nodes, assets } }
}

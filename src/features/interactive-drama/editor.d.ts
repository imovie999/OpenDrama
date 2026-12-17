import type { DramaMediaServices } from "../../../sdk/studio-types"
import type { DramaEditor, EditorSnapshot } from "../../../sdk/studio-types"
export function initializeEditor(
  snapshot?: EditorSnapshot,
  mediaServices?: DramaMediaServices,
  publicStory?: unknown,
  shares?: import("../../../sdk/studio-types").ShareServices
): DramaEditor | undefined

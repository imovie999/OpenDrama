export interface CacheMedia {
  kind: string
  url?: string | null
  reference?: { type: string; id: string } | null
}
export interface CacheProgress {
  total: number
  ready: number
  failed: number
}
export function createDramaPreloader(options?: {
  retryDownload?: boolean
  getCached?: (media: CacheMedia) => string | null | undefined
  resolve?: (
    media: CacheMedia,
    signal: AbortSignal
  ) => Promise<string | null | undefined>
  onProgress?: (progress: CacheProgress) => void
}): {
  peek(media: CacheMedia): string | null
  get(media: CacheMedia, force?: boolean): Promise<string | null>
  warmAll(
    nodes: {
      id: string
      choices?: { targetNodeId?: string | null }[]
      media?: CacheMedia | null
    }[],
    startId?: string | null
  ): Promise<CacheProgress>
  pause(): void
  dispose(): void
}

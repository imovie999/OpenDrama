export interface DramaMediaReference {
  type: "asset" | "media";
  id: string;
}
export interface DramaMediaServices {
  upload(file: File, key: string): Promise<DramaMediaReference>;
  resolve(reference: DramaMediaReference, force?: boolean): Promise<string>;
}
export interface DramaEditor {
  importExistingWork(
    work: { id: string; name: string },
    key: string,
    target?: Element,
    x?: number,
    y?: number,
  ): Promise<void>;
  preview(): void;
  getSnapshot(): EditorSnapshot;
  flushPersistence?: () => Promise<void>;
  importStoryFile(file: File): Promise<void>;
  importWork(
    file: File,
    key: string,
    target?: Element,
    x?: number,
    y?: number,
  ): void;
}
export type DramaWindow = Window & { dramaEditor?: DramaEditor };

export interface EditorSnapshot {
  missingMedia?: boolean;
  version: 1;
  state: Record<string, unknown>;
  panels: unknown;
  closed: string[];
  mediaPanel: unknown;
}

export interface ShareServices {
  link(id: string): string;
  owned(id: string): Promise<ShareResult>;
  revoke(id: string): Promise<unknown>;
  publish(
    id: string,
    revision: number,
    writeId: string,
    story: unknown,
  ): Promise<ShareResult>;
}
interface ShareResult {
  code: string;
  revision: number;
  revoked: boolean;
}

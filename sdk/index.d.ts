import type {
  DramaEditor,
  DramaMediaServices,
  EditorSnapshot,
  ShareServices,
} from "./studio-types";
export type * from "./studio-types";
export interface StudioRuntime {
  document: Document;
  ui: {
    loading: Element;
    brand: HTMLElement;
    toolbar: HTMLElement;
    workspace: HTMLElement;
    libraryButton: HTMLElement;
    projectButton: HTMLElement;
    projectDialog: HTMLDialogElement;
    modals: HTMLElement[];
  };
  mount(options?: {
    project?: string;
    snapshot?: EditorSnapshot;
    media?: DramaMediaServices;
    story?: unknown;
    shares?: ShareServices;
    library?: boolean;
  }): DramaEditor | undefined;
}
export function createStudio(options: {
  container: HTMLElement;
  src: string;
  adapter?: (runtime: StudioRuntime) => void | Promise<void>;
  onReady?: (project?: string) => void;
  onError?: () => void;
}): {
  preview(): Promise<void>;
  importFile(file: File): Promise<void>;
  destroy(): void;
};

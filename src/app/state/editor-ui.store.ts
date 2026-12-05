import { Injectable, signal } from '@angular/core';

export type EditorMode =
  | 'move'
  | 'addState'
  | 'addTransition'
  | 'setInitial'
  | 'setFinal'
  | 'delete';

export interface Viewport {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly zoom: number;
}

export type SelectedElement =
  | { readonly kind: 'state'; readonly id: string }
  | { readonly kind: 'transition'; readonly id: string }
  | null;

export interface PopoverRequest {
  readonly kind: 'new-state' | 'rename-state' | 'new-transition' | 'edit-transition';
  readonly screenX: number;
  readonly screenY: number;
  readonly initialValue: string;
  readonly stateId?: string;
  readonly transitionId?: string;
  readonly worldX?: number;
  readonly worldY?: number;
  readonly fromStateId?: string;
  readonly toStateId?: string;
}

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
}

export interface ConfirmRequest {
  readonly message: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
}

@Injectable({
  providedIn: 'root',
})
export class EditorUiStore {
  readonly mode = signal<EditorMode>('move');
  readonly customNames = signal<boolean>(false);
  readonly snapToGrid = signal<boolean>(false);
  readonly isFullscreen = signal<boolean>(false);
  readonly selectedElement = signal<SelectedElement>(null);
  readonly viewport = signal<Viewport>({ offsetX: 0, offsetY: 0, zoom: 1 });
  readonly popover = signal<PopoverRequest | null>(null);
  readonly toast = signal<ToastMessage | null>(null);
  readonly confirmDialog = signal<ConfirmRequest | null>(null);
  readonly exportPngTick = signal<number>(0);

  private toastSeq = 0;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  setMode(mode: EditorMode): void {
    this.mode.set(mode);
    this.popover.set(null);
  }

  toggleCustomNames(): void {
    this.customNames.update((v) => !v);
  }

  toggleSnapToGrid(): void {
    this.snapToGrid.update((v) => !v);
  }

  setFullscreen(value: boolean): void {
    this.isFullscreen.set(value);
  }

  toggleFullscreen(): void {
    this.isFullscreen.update((v) => !v);
  }

  select(el: SelectedElement): void {
    this.selectedElement.set(el);
  }

  setViewport(next: Viewport): void {
    this.viewport.set({
      offsetX: next.offsetX,
      offsetY: next.offsetY,
      zoom: Math.min(2.5, Math.max(0.4, next.zoom)),
    });
  }

  resetViewport(): void {
    this.viewport.set({ offsetX: 0, offsetY: 0, zoom: 1 });
  }

  requestExportPng(): void {
    this.exportPngTick.update((n) => n + 1);
  }

  openPopover(req: PopoverRequest): void {
    this.popover.set(req);
  }

  closePopover(): void {
    this.popover.set(null);
  }

  showToast(text: string): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toast.set({ id: ++this.toastSeq, text });
    this.toastTimer = setTimeout(() => {
      this.toast.set(null);
      this.toastTimer = null;
    }, 2600);
  }

  requestConfirm(message: string, confirmLabel: string, onConfirm: () => void): void {
    this.confirmDialog.set({ message, confirmLabel, onConfirm });
  }

  closeConfirm(): void {
    this.confirmDialog.set(null);
  }
}

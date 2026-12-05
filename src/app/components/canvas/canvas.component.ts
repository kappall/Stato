import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import { formatSymbols } from '../../core/models/automaton.model';
import {
  Point,
  STATE_RADIUS,
  hitTestState,
  hitTestTransition,
  screenToWorld,
} from '../../renderer/edge-geometry';
import {
  exportAutomatonToPngDataUrl,
  renderAutomaton,
} from '../../renderer/automata-renderer';
import { AutomataStore } from '../../state/automata.store';
import { EditorMode, EditorUiStore } from '../../state/editor-ui.store';
import { SimulationStore } from '../../state/simulation.store';

@Component({
  selector: 'app-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './canvas.component.html',
  styleUrls: ['./canvas.component.scss'],
})
export class CanvasComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  readonly store = inject(AutomataStore);
  readonly ui = inject(EditorUiStore);
  readonly sim = inject(SimulationStore);

  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private cssWidth = 800;
  private cssHeight = 520;
  private rafId: number | null = null;

  private draggingStateId: string | null = null;
  private dragOffset: Point = { x: 0, y: 0 };
  private isPanning = false;
  private panStartScreen: Point = { x: 0, y: 0 };
  private panStartOffset: Point = { x: 0, y: 0 };
  private didDrag = false;

  readonly transitionStartId = signal<string | null>(null);
  private previewCursorWorld: Point | null = null;
  private lastExportTick = 0;

  constructor() {
    effect(() => {
      this.store.automaton();
      this.ui.viewport();
      this.ui.selectedElement();
      this.sim.activeStateIds();
      this.sim.traversedTransitionIds();
      this.transitionStartId();
      this.scheduleDraw();
    });

    effect(() => {
      this.ui.mode();
      this.transitionStartId.set(null);
      this.previewCursorWorld = null;
    });

    effect(() => {
      const fs = this.ui.isFullscreen();
      if (typeof document === 'undefined') return;
      const main = document.querySelector('.main-container') as HTMLElement | null;
      if (fs) {
        main?.classList.add('fullscreen');
        if (!document.fullscreenElement && main?.requestFullscreen) {
          main.requestFullscreen().catch(() => {});
        }
      } else {
        main?.classList.remove('fullscreen');
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
      this.resizeCanvas();
    });

    effect(() => {
      const tick = this.ui.exportPngTick();
      if (tick > this.lastExportTick) {
        this.lastExportTick = tick;
        this.exportPng();
      }
    });
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();

    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(canvas.parentElement);
    }

    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    window.addEventListener('keydown', this.onKeyDown);
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private readonly onFullscreenChange = () => {
    if (!document.fullscreenElement && this.ui.isFullscreen()) {
      this.ui.setFullscreen(false);
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      const sel = this.ui.selectedElement();
      if (sel) {
        e.preventDefault();
        if (sel.kind === 'state') {
          this.store.removeState(sel.id);
        } else {
          this.store.removeTransition(sel.id);
        }
        this.ui.select(null);
      }
    }
  };

  cursorStyle(): string {
    if (this.isPanning || this.draggingStateId) return 'grabbing';
    const mode: EditorMode = this.ui.mode();
    switch (mode) {
      case 'addState':
        return 'crosshair';
      case 'addTransition':
      case 'setInitial':
      case 'setFinal':
      case 'delete':
        return 'pointer';
      case 'move':
      default:
        return 'grab';
    }
  }

  onMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    const screen = this.getScreenPos(event);
    const world = screenToWorld(screen, this.ui.viewport());
    this.didDrag = false;

    if (this.ui.mode() === 'move') {
      const hitState = hitTestState(world, this.store.states(), STATE_RADIUS);
      if (hitState) {
        this.draggingStateId = hitState.id;
        this.dragOffset = { x: world.x - hitState.x, y: world.y - hitState.y };
        this.store.beginDrag();
        this.ui.select({ kind: 'state', id: hitState.id });
      } else {
        const hitEdge = hitTestTransition(world, this.store.automaton());
        if (hitEdge) {
          this.ui.select({ kind: 'transition', id: hitEdge.id });
        } else {
          this.ui.select(null);
          this.isPanning = true;
          this.panStartScreen = screen;
          const vp = this.ui.viewport();
          this.panStartOffset = { x: vp.offsetX, y: vp.offsetY };
        }
      }
    }
  }

  onMouseMove(event: MouseEvent): void {
    const screen = this.getScreenPos(event);
    const world = screenToWorld(screen, this.ui.viewport());

    if (this.isPanning) {
      const dx = screen.x - this.panStartScreen.x;
      const dy = screen.y - this.panStartScreen.y;
      if (Math.hypot(dx, dy) > 3) this.didDrag = true;
      this.ui.setViewport({
        offsetX: this.panStartOffset.x + dx,
        offsetY: this.panStartOffset.y + dy,
        zoom: this.ui.viewport().zoom,
      });
      return;
    }

    if (this.draggingStateId) {
      this.didDrag = true;
      this.store.moveStatePreview(
        this.draggingStateId,
        this.snap(world.x - this.dragOffset.x),
        this.snap(world.y - this.dragOffset.y)
      );
      return;
    }

    if (this.ui.mode() === 'addTransition' && this.transitionStartId()) {
      this.previewCursorWorld = world;
      this.scheduleDraw();
    }
  }

  onMouseUp(): void {
    if (this.isPanning) this.isPanning = false;
    if (this.draggingStateId) {
      this.draggingStateId = null;
      this.store.commitDrag();
    }
  }

  onClick(event: MouseEvent): void {
    if (this.didDrag) {
      this.didDrag = false;
      return;
    }
    const screen = this.getScreenPos(event);
    const world = screenToWorld(screen, this.ui.viewport());
    const hitState = hitTestState(world, this.store.states(), STATE_RADIUS);
    const mode = this.ui.mode();

    switch (mode) {
      case 'addState': {
        const x = this.snap(world.x);
        const y = this.snap(world.y);
        if (this.ui.customNames()) {
          this.ui.openPopover({
            kind: 'new-state',
            screenX: event.clientX,
            screenY: event.clientY,
            initialValue: `q${this.store.states().length}`,
            worldX: x,
            worldY: y,
          });
        } else {
          const added = this.store.addState(x, y);
          this.ui.select({ kind: 'state', id: added.id });
        }
        break;
      }

      case 'addTransition': {
        if (hitState) {
          const startId = this.transitionStartId();
          if (!startId) {
            this.transitionStartId.set(hitState.id);
          } else {
            this.ui.openPopover({
              kind: 'new-transition',
              screenX: event.clientX,
              screenY: event.clientY,
              initialValue: 'a',
              fromStateId: startId,
              toStateId: hitState.id,
            });
            this.transitionStartId.set(null);
            this.previewCursorWorld = null;
          }
        } else {
          this.transitionStartId.set(null);
          this.previewCursorWorld = null;
        }
        break;
      }

      case 'setInitial': {
        if (hitState) this.store.setInitialState(hitState.id);
        break;
      }

      case 'setFinal': {
        if (hitState) this.store.toggleFinalState(hitState.id);
        break;
      }

      case 'delete': {
        if (hitState) {
          this.store.removeState(hitState.id);
          this.ui.select(null);
        } else {
          const hitEdge = hitTestTransition(world, this.store.automaton());
          if (hitEdge) {
            this.store.removeTransition(hitEdge.id);
            this.ui.select(null);
          }
        }
        break;
      }

      case 'move':
        break;
    }
  }

  onDoubleClick(event: MouseEvent): void {
    const screen = this.getScreenPos(event);
    const world = screenToWorld(screen, this.ui.viewport());
    const hitState = hitTestState(world, this.store.states(), STATE_RADIUS);
    if (hitState) {
      this.ui.openPopover({
        kind: 'rename-state',
        screenX: event.clientX,
        screenY: event.clientY,
        initialValue: hitState.name,
        stateId: hitState.id,
      });
      return;
    }

    const hitEdge = hitTestTransition(world, this.store.automaton());
    if (hitEdge) {
      this.ui.openPopover({
        kind: 'edit-transition',
        screenX: event.clientX,
        screenY: event.clientY,
        initialValue: formatSymbols(hitEdge.symbols),
        transitionId: hitEdge.id,
      });
    }
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    const screen = this.getScreenPos(event);
    const vp = this.ui.viewport();
    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.min(2.5, Math.max(0.4, vp.zoom * factor));
    const worldBefore = screenToWorld(screen, vp);
    this.ui.setViewport({
      offsetX: screen.x - worldBefore.x * nextZoom,
      offsetY: screen.y - worldBefore.y * nextZoom,
      zoom: nextZoom,
    });
  }

  private snap(val: number): number {
    return this.ui.snapToGrid() ? Math.round(val / 28) * 28 : Math.round(val);
  }

  private getScreenPos(event: MouseEvent): Point {
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private resizeCanvas(): void {
    if (!this.canvasRef?.nativeElement) return;
    const canvas = this.canvasRef.nativeElement;
    const container = canvas.parentElement;
    if (!container) return;

    this.cssWidth = Math.max(300, container.clientWidth || 800);
    this.cssHeight = Math.max(340, container.clientHeight || 500);

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.style.width = `${this.cssWidth}px`;
    canvas.style.height = `${this.cssHeight}px`;
    canvas.width = Math.floor(this.cssWidth * dpr);
    canvas.height = Math.floor(this.cssHeight * dpr);

    this.ctx = canvas.getContext('2d');
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.drawNow();
    }
  }

  private scheduleDraw(): void {
    if (!this.ctx || this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.drawNow();
    });
  }

  private drawNow(): void {
    if (!this.ctx) return;
    renderAutomaton(this.ctx, this.store.automaton(), {
      width: this.cssWidth,
      height: this.cssHeight,
      viewport: this.ui.viewport(),
      showGrid: true,
      backgroundColor: '#f4f3ef',
      activeStateIds: this.sim.activeStateIds(),
      traversedTransitionIds: this.sim.traversedTransitionIds(),
      selectedElement: this.ui.selectedElement(),
      transitionStartId: this.transitionStartId(),
      previewCursorWorld: this.previewCursorWorld,
    });
  }

  private exportPng(): void {
    const dataUrl = exportAutomatonToPngDataUrl(this.store.automaton());
    if (!dataUrl) {
      this.ui.showToast('Add at least one state before exporting.');
      return;
    }
    const link = document.createElement('a');
    link.download = 'stato-automa.png';
    link.href = dataUrl;
    link.click();
    this.ui.showToast('Exported stato-automa.png');
  }
}

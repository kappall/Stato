import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EPSILON } from '../../core/models/automaton.model';
import { AutomataStore } from '../../state/automata.store';
import { EditorUiStore } from '../../state/editor-ui.store';

@Component({
  selector: 'app-inline-popover',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (req(); as p) {
      <div
        class="popover-backdrop"
        (click)="cancel()"
        (keydown.escape)="cancel()">
      </div>
      <form
        class="popover-card"
        [style.left.px]="clampedLeft()"
        [style.top.px]="clampedTop()"
        (submit)="submit($event)"
        (keydown.escape)="cancel()">
        <div class="popover-header">
          <span>{{ title() }}</span>
          @if (isTransition()) {
            <button
              type="button"
              class="eps-btn"
              (click)="insertEpsilon()"
              title="Insert ε (epsilon)">
              + ε
            </button>
          }
        </div>
        <div class="popover-row">
          <input
            #textInput
            type="text"
            class="popover-input"
            [ngModel]="value()"
            (ngModelChange)="value.set($event)"
            name="popoverValue"
            [placeholder]="placeholder()"
            autocomplete="off"
          />
          <button type="submit" class="popover-ok">OK</button>
        </div>
        @if (isTransition()) {
          <p class="popover-hint">Comma-separated symbols (e.g. a, b or ε)</p>
        }
      </form>
    }
  `,
  styles: [`
    .popover-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1090;
    }
    .popover-card {
      position: fixed;
      z-index: 1100;
      width: 240px;
      background: #ffffff;
      border: 2px solid #141414;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .popover-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #141414;
    }
    .eps-btn {
      border: 1px solid #141414;
      background: #f4f3ef;
      color: #141414;
      padding: 2px 7px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .eps-btn:hover {
      background: #141414;
      color: #f4f3ef;
    }
    .popover-row {
      display: flex;
      gap: 6px;
    }
    .popover-input {
      flex: 1;
      min-width: 0;
      padding: 5px 7px;
      border: 1px solid #141414;
      background: #f4f3ef;
      color: #141414;
      font-size: 13px;
    }
    .popover-input:focus {
      outline: 2px solid #141414;
      outline-offset: -2px;
    }
    .popover-ok {
      padding: 5px 10px;
      border: 1px solid #141414;
      background: #141414;
      color: #f4f3ef;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .popover-hint {
      margin: 0;
      font-size: 11px;
      color: #686762;
    }
  `],
})
export class InlinePopoverComponent implements AfterViewInit {
  @ViewChild('textInput') textInput?: ElementRef<HTMLInputElement>;

  private readonly ui = inject(EditorUiStore);
  private readonly store = inject(AutomataStore);

  readonly req = this.ui.popover;
  readonly value = signal('');

  readonly isTransition = computed(() => {
    const k = this.req()?.kind;
    return k === 'new-transition' || k === 'edit-transition';
  });

  readonly title = computed(() => {
    switch (this.req()?.kind) {
      case 'new-state':
        return 'New State Name';
      case 'rename-state':
        return 'Rename State';
      case 'new-transition':
        return 'Transition Symbol(s)';
      case 'edit-transition':
        return 'Edit Transition Symbol(s)';
      default:
        return '';
    }
  });

  readonly placeholder = computed(() =>
    this.isTransition() ? 'a, b, ε' : 'q0'
  );

  readonly clampedLeft = computed(() => {
    const x = this.req()?.screenX ?? 0;
    const maxW = typeof window !== 'undefined' ? window.innerWidth - 256 : 800;
    return Math.max(12, Math.min(x - 120, maxW));
  });

  readonly clampedTop = computed(() => {
    const y = this.req()?.screenY ?? 0;
    const maxH = typeof window !== 'undefined' ? window.innerHeight - 130 : 600;
    return Math.max(12, Math.min(y + 14, maxH));
  });

  constructor() {
    effect(() => {
      const p = this.req();
      if (p) {
        this.value.set(p.initialValue);
        setTimeout(() => {
          const el = this.textInput?.nativeElement;
          if (el) {
            el.focus();
            el.select();
          }
        }, 0);
      }
    });
  }

  ngAfterViewInit(): void {
    if (this.req()) {
      this.textInput?.nativeElement.focus();
    }
  }

  insertEpsilon(): void {
    const cur = this.value().trim();
    if (!cur) {
      this.value.set(EPSILON);
    } else if (!cur.split(',').map((s) => s.trim()).includes(EPSILON)) {
      this.value.set(`${cur}, ${EPSILON}`);
    }
    this.textInput?.nativeElement.focus();
  }

  submit(event: Event): void {
    event.preventDefault();
    const p = this.req();
    if (!p) return;

    const val = this.value().trim();
    switch (p.kind) {
      case 'new-state':
        if (val && p.worldX !== undefined && p.worldY !== undefined) {
          this.store.addState(p.worldX, p.worldY, val);
        }
        break;
      case 'rename-state':
        if (val && p.stateId) {
          this.store.renameState(p.stateId, val);
        }
        break;
      case 'new-transition':
        if (val && p.fromStateId && p.toStateId) {
          this.store.addTransition(p.fromStateId, p.toStateId, val);
        }
        break;
      case 'edit-transition':
        if (p.transitionId) {
          this.store.updateTransitionSymbols(p.transitionId, val);
        }
        break;
    }

    this.ui.closePopover();
  }

  cancel(): void {
    this.ui.closePopover();
  }
}

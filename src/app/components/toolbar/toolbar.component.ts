import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  inject,
} from '@angular/core';
import { AutomataStore } from '../../state/automata.store';
import { EditorMode, EditorUiStore } from '../../state/editor-ui.store';

@Component({
  selector: 'app-toolbar',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toolbar.component.html',
  styleUrls: ['./toolbar.component.scss'],
})
export class ToolbarComponent {
  readonly store = inject(AutomataStore);
  readonly ui = inject(EditorUiStore);

  @HostListener('window:keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const isTyping =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable);

    if ((event.metaKey || event.ctrlKey) && !isTyping) {
      const k = event.key.toLowerCase();
      if (k === 'z' && !event.shiftKey) {
        event.preventDefault();
        this.store.undo();
        return;
      }
      if ((k === 'z' && event.shiftKey) || k === 'y') {
        event.preventDefault();
        this.store.redo();
        return;
      }
    }

    if (event.metaKey || event.ctrlKey || event.altKey || isTyping) return;

    switch (event.key.toLowerCase()) {
      case 'a':
        this.setMode('addState');
        break;
      case 't':
        this.setMode('addTransition');
        break;
      case 'i':
        this.setMode('setInitial');
        break;
      case 'f':
        this.setMode('setFinal');
        break;
      case 'm':
      case 'escape':
        this.setMode('move');
        break;
      case 'd':
        this.setMode('delete');
        break;
      case 'e':
        event.preventDefault();
        this.exportPng();
        break;
      case ' ':
        event.preventDefault();
        this.toggleFullscreen();
        break;
    }
  }

  setMode(mode: EditorMode): void {
    this.ui.setMode(mode);
  }

  isActive(mode: EditorMode): boolean {
    return this.ui.mode() === mode;
  }

  toggleCustomNames(): void {
    this.ui.toggleCustomNames();
  }

  exportPng(): void {
    this.ui.requestExportPng();
  }

  toggleFullscreen(): void {
    this.ui.toggleFullscreen();
  }

  clearAll(): void {
    if (this.store.states().length === 0) return;
    this.ui.requestConfirm(
      'Clear all states and transitions?',
      'Clear',
      () => {
        this.store.clearAutomaton();
        this.ui.select(null);
        this.ui.setMode('move');
      }
    );
  }
}

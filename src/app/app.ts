import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToolbarComponent } from './components/toolbar/toolbar.component';
import { CanvasComponent } from './components/canvas/canvas.component';
import { SimulationPanelComponent } from './components/simulation-panel/simulation-panel.component';
import { InlinePopoverComponent } from './components/inline-popover/inline-popover.component';
import { EditorUiStore } from './state/editor-ui.store';

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ToolbarComponent,
    CanvasComponent,
    SimulationPanelComponent,
    InlinePopoverComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly ui = inject(EditorUiStore);

  confirmAction(): void {
    const dlg = this.ui.confirmDialog();
    if (dlg) {
      dlg.onConfirm();
      this.ui.closeConfirm();
    }
  }
}

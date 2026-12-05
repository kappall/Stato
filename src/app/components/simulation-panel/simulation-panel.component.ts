import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SimulationStore } from '../../state/simulation.store';

@Component({
  selector: 'app-simulation-panel',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './simulation-panel.component.html',
  styleUrl: './simulation-panel.component.scss',
})
export class SimulationPanelComponent {
  readonly sim = inject(SimulationStore);

  readonly tapeCharacters = computed(() => Array.from(this.sim.inputString()));

  readonly consumedCount = computed(() => {
    const step = this.sim.currentStep();
    if (!step) return 0;
    return this.tapeCharacters().length - Array.from(step.remainingInput).length;
  });

  readonly kindLabel = computed(() => {
    const kind = this.sim.result()?.kind;
    if (kind === 'EPSILON_NFA') return 'ε-NFA';
    return kind ?? 'DFA';
  });

  run(): void {
    this.sim.run();
  }

  togglePlay(): void {
    this.sim.togglePlay();
  }

  prevStep(): void {
    this.sim.pause();
    this.sim.previousStep();
  }

  nextStep(): void {
    this.sim.pause();
    this.sim.nextStep();
  }

  reset(): void {
    this.sim.reset();
  }
}

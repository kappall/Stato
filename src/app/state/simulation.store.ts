import { Injectable, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  SimulationResult,
  SimulationStep,
  runSimulation,
} from '../core/engine/simulator';
import { AutomataStore } from './automata.store';

@Injectable({
  providedIn: 'root',
})
export class SimulationStore implements OnDestroy {
  private readonly automataStore = inject(AutomataStore);

  readonly inputString = signal<string>('');
  readonly result = signal<SimulationResult | null>(null);
  readonly currentStepIndex = signal<number>(-1);
  readonly isPlaying = signal<boolean>(false);

  private playTimer: ReturnType<typeof setInterval> | null = null;

  readonly steps = computed<readonly SimulationStep[]>(
    () => this.result()?.steps ?? []
  );

  readonly isSimulating = computed(() => this.result() !== null);

  readonly currentStep = computed<SimulationStep | null>(() => {
    const idx = this.currentStepIndex();
    const steps = this.steps();
    return idx >= 0 && idx < steps.length ? steps[idx] : null;
  });

  readonly activeStateIds = computed<readonly string[]>(
    () => this.currentStep()?.currentStates ?? []
  );

  readonly traversedTransitionIds = computed<readonly string[]>(
    () => this.currentStep()?.traversedTransitionIds ?? []
  );

  constructor() {
    effect(() => {
      this.automataStore.automaton();
      untracked(() => {
        if (this.result() !== null) {
          this.reset();
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.pause();
  }

  setInput(value: string): void {
    this.inputString.set(value);
  }

  run(overrideInput?: string): SimulationResult {
    this.pause();
    if (overrideInput !== undefined) {
      this.inputString.set(overrideInput);
    }
    const res = runSimulation(this.automataStore.automaton(), this.inputString());
    this.result.set(res);
    this.currentStepIndex.set(0);
    return res;
  }

  nextStep(): void {
    const idx = this.currentStepIndex();
    if (idx < this.steps().length - 1) {
      this.currentStepIndex.set(idx + 1);
    }
  }

  previousStep(): void {
    const idx = this.currentStepIndex();
    if (idx > 0) {
      this.currentStepIndex.set(idx - 1);
    }
  }

  play(intervalMs = 700): void {
    if (!this.isSimulating()) {
      this.run();
    }
    const total = this.steps().length;
    if (total === 0) return;

    if (this.currentStepIndex() >= total - 1) {
      this.currentStepIndex.set(0);
    }

    this.pause();
    this.isPlaying.set(true);
    this.playTimer = setInterval(() => {
      const idx = this.currentStepIndex();
      if (idx < this.steps().length - 1) {
        this.currentStepIndex.set(idx + 1);
      } else {
        this.pause();
      }
    }, intervalMs);
  }

  pause(): void {
    if (this.playTimer !== null) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    }
    if (this.isPlaying()) {
      this.isPlaying.set(false);
    }
  }

  togglePlay(): void {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  reset(): void {
    this.pause();
    this.result.set(null);
    this.currentStepIndex.set(-1);
  }
}

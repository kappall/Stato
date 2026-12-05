import { TestBed } from '@angular/core/testing';
import { AutomataStore } from './automata.store';
import { SimulationStore } from './simulation.store';

describe('SimulationStore', () => {
  let automataStore: AutomataStore;
  let simStore: SimulationStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    automataStore = TestBed.inject(AutomataStore);
    simStore = TestBed.inject(SimulationStore);
  });

  it('retains simulation result after flushEffects and clears on edit', () => {
    const s0 = automataStore.addState(100, 100);
    const s1 = automataStore.addState(260, 100);
    automataStore.toggleFinalState(s1.id);
    automataStore.addTransition(s0.id, s1.id, '1');
    TestBed.flushEffects();

    simStore.run('1');
    TestBed.flushEffects();

    expect(simStore.isSimulating()).toBe(true);
    expect(simStore.result()?.accepted).toBe(true);
    expect(simStore.currentStepIndex()).toBe(0);

    simStore.nextStep();
    TestBed.flushEffects();
    expect(simStore.currentStepIndex()).toBe(1);
    expect(simStore.activeStateIds()).toEqual([s1.id]);

    automataStore.addState(400, 100);
    TestBed.flushEffects();
    expect(simStore.isSimulating()).toBe(false);
    expect(simStore.result()).toBeNull();
  });
});

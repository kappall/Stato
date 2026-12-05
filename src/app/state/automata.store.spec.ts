import { TestBed } from '@angular/core/testing';
import { AutomataStore } from './automata.store';

describe('AutomataStore', () => {
  let store: AutomataStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(AutomataStore);
  });

  it('marks first state as initial and supports CRUD', () => {
    const s0 = store.addState(50, 50);
    const s1 = store.addState(150, 50, 'accept');
    expect(s0.isInitial).toBe(true);
    expect(s1.isInitial).toBe(false);
    expect(s1.name).toBe('accept');

    store.toggleFinalState(s1.id);
    expect(store.states()[1].isFinal).toBe(true);

    store.setInitialState(s1.id);
    expect(store.states()[0].isInitial).toBe(false);
    expect(store.states()[1].isInitial).toBe(true);
  });

  it('merges symbols when adding a transition on an existing (from, to) pair', () => {
    const s0 = store.addState(0, 0);
    const s1 = store.addState(100, 0);
    store.addTransition(s0.id, s1.id, 'a');
    store.addTransition(s0.id, s1.id, 'b, a');

    expect(store.transitions().length).toBe(1);
    expect(store.transitions()[0].symbols).toEqual(['a', 'b']);
  });

  it('supports undo and redo across edits and drag commits', () => {
    const s0 = store.addState(10, 10);
    expect(store.canUndo()).toBe(true);

    store.beginDrag();
    store.moveStatePreview(s0.id, 100, 200);
    store.commitDrag();
    expect(store.states()[0].x).toBe(100);

    store.undo();
    expect(store.states()[0].x).toBe(10);
    expect(store.canRedo()).toBe(true);

    store.redo();
    expect(store.states()[0].x).toBe(100);
  });

  it('removes incident transitions when deleting a state', () => {
    const s0 = store.addState(0, 0);
    const s1 = store.addState(100, 0);
    store.addTransition(s0.id, s1.id, '0');
    store.removeState(s1.id);

    expect(store.states().length).toBe(1);
    expect(store.transitions().length).toBe(0);
  });
});

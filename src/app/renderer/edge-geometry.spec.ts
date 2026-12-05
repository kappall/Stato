import { Automaton } from '../core/models/automaton.model';
import {
  computeAutomatonBounds,
  computeEdgeGeometry,
  hitTestState,
  hitTestTransition,
  screenToWorld,
  worldToScreen,
} from './edge-geometry';

describe('edge-geometry', () => {
  const automaton: Automaton = {
    states: [
      { id: '0', name: 'q0', x: 100, y: 100, isInitial: true, isFinal: false },
      { id: '1', name: 'q1', x: 300, y: 100, isInitial: false, isFinal: true },
    ],
    transitions: [
      { id: 't0', from: '0', to: '1', symbols: ['a'] },
      { id: 't1', from: '1', to: '0', symbols: ['b'] },
      { id: 't2', from: '0', to: '0', symbols: ['0', '1'] },
    ],
  };

  it('round-trips screen and world coordinates under zoom and pan', () => {
    const vp = { offsetX: 40, offsetY: -20, zoom: 1.5 };
    const world = { x: 120, y: 80 };
    const screen = worldToScreen(world, vp);
    const back = screenToWorld(screen, vp);
    expect(back.x).toBeCloseTo(world.x, 5);
    expect(back.y).toBeCloseTo(world.y, 5);
  });

  it('curves bidirectional transitions in opposite directions', () => {
    const g0 = computeEdgeGeometry(automaton.transitions[0], automaton);
    const g1 = computeEdgeGeometry(automaton.transitions[1], automaton);
    expect(g0?.kind).toBe('curve');
    expect(g1?.kind).toBe('curve');
    if (g0?.kind === 'curve' && g1?.kind === 'curve') {
      expect(g0.isCurved).toBe(true);
      expect(g1.isCurved).toBe(true);
      // Control points should lie on opposite sides of y=100
      expect((g0.control.y - 100) * (g1.control.y - 100)).toBeLessThan(0);
    }
  });

  it('hit-tests states and transitions accurately', () => {
    expect(hitTestState({ x: 105, y: 105 }, automaton.states)?.id).toBe('0');
    expect(hitTestState({ x: 200, y: 200 }, automaton.states)).toBeNull();

    const g0 = computeEdgeGeometry(automaton.transitions[0], automaton);
    expect(g0).toBeTruthy();
    if (g0) {
      expect(hitTestTransition(g0.labelPos, automaton)?.id).toBe('t0');
    }

    const gLoop = computeEdgeGeometry(automaton.transitions[2], automaton);
    expect(gLoop?.kind).toBe('self-loop');
    if (gLoop?.kind === 'self-loop') {
      expect(hitTestTransition(gLoop.labelPos, automaton)?.id).toBe('t2');
    }
  });

  it('computes non-empty bounding box covering initial arrow and self-loop', () => {
    const bounds = computeAutomatonBounds(automaton);
    expect(bounds).not.toBeNull();
    if (bounds) {
      expect(bounds.minX).toBeLessThan(100 - 30 - 30);
      expect(bounds.minY).toBeLessThan(100 - 30 - 30);
      expect(bounds.maxX).toBeGreaterThanOrEqual(330);
    }
    expect(computeAutomatonBounds({ states: [], transitions: [] })).toBeNull();
  });
});

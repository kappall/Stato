import {
  Automaton,
  StateNode,
  TransitionEdge,
  formatSymbols,
} from '../core/models/automaton.model';
import { Viewport } from '../state/editor-ui.store';

export const STATE_RADIUS = 30;
export const LOOP_RADIUS = 18;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface SelfLoopGeometry {
  readonly kind: 'self-loop';
  readonly edge: TransitionEdge;
  readonly label: string;
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly arrowTip: Point;
  readonly arrowAngle: number;
  readonly labelPos: Point;
}

export interface CurveEdgeGeometry {
  readonly kind: 'curve';
  readonly edge: TransitionEdge;
  readonly label: string;
  readonly start: Point;
  readonly control: Point;
  readonly end: Point;
  readonly arrowAngle: number;
  readonly labelPos: Point;
  readonly isCurved: boolean;
}

export type EdgeGeometry = SelfLoopGeometry | CurveEdgeGeometry;

export function screenToWorld(screen: Point, viewport: Viewport): Point {
  return {
    x: (screen.x - viewport.offsetX) / viewport.zoom,
    y: (screen.y - viewport.offsetY) / viewport.zoom,
  };
}

export function worldToScreen(world: Point, viewport: Viewport): Point {
  return {
    x: world.x * viewport.zoom + viewport.offsetX,
    y: world.y * viewport.zoom + viewport.offsetY,
  };
}

export function computeEdgeGeometry(
  edge: TransitionEdge,
  automaton: Automaton,
  stateRadius = STATE_RADIUS
): EdgeGeometry | null {
  const from = automaton.states.find((s) => s.id === edge.from);
  const to = automaton.states.find((s) => s.id === edge.to);
  if (!from || !to) return null;

  const label = formatSymbols(edge.symbols);

  if (from.id === to.id) {
    const r = LOOP_RADIUS;
    const cx = from.x;
    const cy = from.y - stateRadius - r + 4;
    const startAngle = Math.PI * 0.72;
    const endAngle = Math.PI * 2.28;
    const tipAngle = endAngle;
    const arrowTip: Point = {
      x: cx + r * Math.cos(tipAngle),
      y: cy + r * Math.sin(tipAngle),
    };
    // Tangent direction of clockwise-increasing angle on canvas
    const arrowAngle = tipAngle + Math.PI / 2;
    return {
      kind: 'self-loop',
      edge,
      label,
      cx,
      cy,
      radius: r,
      startAngle,
      endAngle,
      arrowTip,
      arrowAngle,
      labelPos: { x: cx, y: cy - r - 12 },
    };
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const nx = -dy / dist; // unit normal (perpendicular)
  const ny = dx / dist;

  const reverseExists = automaton.transitions.some(
    (other) => other.from === to.id && other.to === from.id
  );

  // Detect if another state sits on or near the straight segment (from -> to)
  const hasBlockingState = automaton.states.some((other) => {
    if (other.id === from.id || other.id === to.id) return false;
    return distToSegment(other, from, to) < stateRadius * 1.45;
  });

  const needsCurve = reverseExists || hasBlockingState;
  // When routing around a blocking state horizontally, prefer curving downward (+Y)
  // so the detour never collides with top self-loops.
  const detourSign =
    hasBlockingState && !reverseExists && ny < 0 ? -1 : 1;
  const curveOffset = hasBlockingState
    ? detourSign * Math.min(125, Math.max(85, dist * 0.3))
    : reverseExists
    ? Math.min(48, Math.max(28, dist * 0.16))
    : 0;

  // Offset start/end anchor angles slightly when curved so opposing arrows never collide
  const anchorSpread = hasBlockingState
    ? detourSign * 0.42
    : reverseExists
    ? 0.24
    : 0;
  const startAngle = angle + anchorSpread;
  const endAngle = angle + Math.PI - anchorSpread;

  const start: Point = {
    x: from.x + stateRadius * Math.cos(startAngle),
    y: from.y + stateRadius * Math.sin(startAngle),
  };
  const end: Point = {
    x: to.x + stateRadius * Math.cos(endAngle),
    y: to.y + stateRadius * Math.sin(endAngle),
  };

  const mid: Point = {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
  };
  const control: Point = {
    x: mid.x + nx * curveOffset,
    y: mid.y + ny * curveOffset,
  };

  // Quadratic Bézier midpoint at t = 0.5
  const curveMid: Point = {
    x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
    y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
  };

  const labelOffset = needsCurve ? detourSign * 16 : -16;
  const labelPos: Point = {
    x: curveMid.x + nx * labelOffset,
    y: curveMid.y + ny * labelOffset,
  };

  const arrowAngle = Math.atan2(end.y - control.y, end.x - control.x);

  return {
    kind: 'curve',
    edge,
    label,
    start,
    control,
    end,
    arrowAngle,
    labelPos,
    isCurved: needsCurve,
  };
}

export function hitTestState(
  worldPos: Point,
  states: readonly StateNode[],
  radius = STATE_RADIUS
): StateNode | null {
  for (let i = states.length - 1; i >= 0; i--) {
    const s = states[i];
    if (Math.hypot(worldPos.x - s.x, worldPos.y - s.y) <= radius) {
      return s;
    }
  }
  return null;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

function evalQuadBezier(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function hitTestTransition(
  worldPos: Point,
  automaton: Automaton,
  tolerance = 12
): TransitionEdge | null {
  for (let i = automaton.transitions.length - 1; i >= 0; i--) {
    const edge = automaton.transitions[i];
    const geom = computeEdgeGeometry(edge, automaton);
    if (!geom) continue;

    // Check label hit box first (easy target for clicking labels)
    const labelHalfW = Math.max(16, geom.label.length * 4.5 + 8);
    if (
      Math.abs(worldPos.x - geom.labelPos.x) <= labelHalfW &&
      Math.abs(worldPos.y - geom.labelPos.y) <= 13
    ) {
      return edge;
    }

    if (geom.kind === 'self-loop') {
      const distToRing = Math.abs(
        Math.hypot(worldPos.x - geom.cx, worldPos.y - geom.cy) - geom.radius
      );
      if (distToRing <= tolerance) {
        return edge;
      }
    } else {
      const samples = 14;
      let prev = geom.start;
      for (let s = 1; s <= samples; s++) {
        const cur = evalQuadBezier(geom.start, geom.control, geom.end, s / samples);
        if (distToSegment(worldPos, prev, cur) <= tolerance) {
          return edge;
        }
        prev = cur;
      }
    }
  }
  return null;
}

export function computeAutomatonBounds(
  automaton: Automaton,
  stateRadius = STATE_RADIUS
): Bounds | null {
  if (automaton.states.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const s of automaton.states) {
    const leftExtra = s.isInitial ? 42 : 0;
    include(s.x - stateRadius - leftExtra, s.y - stateRadius);
    include(s.x + stateRadius, s.y + stateRadius);
  }

  for (const edge of automaton.transitions) {
    const geom = computeEdgeGeometry(edge, automaton, stateRadius);
    if (!geom) continue;
    if (geom.kind === 'self-loop') {
      include(geom.cx - geom.radius - 10, geom.cy - geom.radius - 26);
      include(geom.cx + geom.radius + 10, geom.cy + geom.radius);
    } else {
      include(geom.labelPos.x - 24, geom.labelPos.y - 14);
      include(geom.labelPos.x + 24, geom.labelPos.y + 14);
      include(geom.control.x, geom.control.y);
    }
  }

  return { minX, minY, maxX, maxY };
}

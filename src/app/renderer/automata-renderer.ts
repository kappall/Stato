import { Automaton, StateNode } from '../core/models/automaton.model';
import { SelectedElement, Viewport } from '../state/editor-ui.store';
import {
  Point,
  STATE_RADIUS,
  computeAutomatonBounds,
  computeEdgeGeometry,
} from './edge-geometry';

export interface RenderOptions {
  readonly width: number;
  readonly height: number;
  readonly viewport: Viewport;
  readonly showGrid: boolean;
  readonly backgroundColor: string;
  readonly activeStateIds?: readonly string[];
  readonly traversedTransitionIds?: readonly string[];
  readonly selectedElement?: SelectedElement;
  readonly transitionStartId?: string | null;
  readonly previewCursorWorld?: Point | null;
}

const INK = '#141414';
const SIGNAL = '#d9381e';
const SURFACE = '#ffffff';
const GRID = '#d8d6ce';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function renderAutomaton(
  ctx: CanvasRenderingContext2D,
  automaton: Automaton,
  opts: RenderOptions
): void {
  const { width, height, viewport } = opts;

  ctx.save();
  ctx.fillStyle = opts.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  if (opts.showGrid) {
    drawGrid(ctx, width, height, viewport);
  }

  ctx.translate(viewport.offsetX, viewport.offsetY);
  ctx.scale(viewport.zoom, viewport.zoom);

  if (opts.transitionStartId && opts.previewCursorWorld) {
    const startState = automaton.states.find((s) => s.id === opts.transitionStartId);
    if (startState) {
      drawPreviewLine(ctx, startState, opts.previewCursorWorld);
    }
  }

  drawTransitions(ctx, automaton, opts);
  drawStates(ctx, automaton.states, opts);

  ctx.restore();
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: Viewport
): void {
  const step = 28 * viewport.zoom;
  if (step < 12) return;

  const startX = ((viewport.offsetX % step) + step) % step;
  const startY = ((viewport.offsetY % step) + step) % step;

  ctx.fillStyle = GRID;
  for (let x = startX; x < width; x += step) {
    for (let y = startY; y < height; y += step) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
}

function drawPreviewLine(
  ctx: CanvasRenderingContext2D,
  from: StateNode,
  target: Point
): void {
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  const startX = from.x + STATE_RADIUS * Math.cos(angle);
  const startY = from.y + STATE_RADIUS * Math.sin(angle);

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  drawArrowhead(ctx, target.x, target.y, angle);
  ctx.restore();
}

function drawTransitions(
  ctx: CanvasRenderingContext2D,
  automaton: Automaton,
  opts: RenderOptions
): void {
  const traversed = new Set(opts.traversedTransitionIds ?? []);
  const selectedId =
    opts.selectedElement?.kind === 'transition' ? opts.selectedElement.id : null;

  for (const edge of automaton.transitions) {
    const geom = computeEdgeGeometry(edge, automaton);
    if (!geom) continue;

    const isHighlighted = traversed.has(edge.id) || selectedId === edge.id;
    const color = isHighlighted ? SIGNAL : INK;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = isHighlighted ? 2.25 : 1.5;

    if (geom.kind === 'self-loop') {
      ctx.beginPath();
      ctx.arc(geom.cx, geom.cy, geom.radius, geom.startAngle, geom.endAngle);
      ctx.stroke();
      drawArrowhead(ctx, geom.arrowTip.x, geom.arrowTip.y, geom.arrowAngle);
    } else {
      ctx.beginPath();
      ctx.moveTo(geom.start.x, geom.start.y);
      ctx.quadraticCurveTo(geom.control.x, geom.control.y, geom.end.x, geom.end.y);
      ctx.stroke();
      drawArrowhead(ctx, geom.end.x, geom.end.y, geom.arrowAngle);
    }

    drawFlatLabel(ctx, geom.label, geom.labelPos.x, geom.labelPos.y, isHighlighted, opts.backgroundColor);
    ctx.restore();
  }
}

function drawFlatLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  highlighted: boolean,
  bgColor: string
): void {
  ctx.font = `${highlighted ? '700' : '600'} 12px ${FONT_MONO}`;
  const w = Math.max(18, ctx.measureText(text).width + 10);
  const h = 18;

  ctx.save();
  ctx.fillStyle = highlighted ? SIGNAL : bgColor;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = highlighted ? SIGNAL : INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);

  ctx.fillStyle = highlighted ? SURFACE : INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function drawStates(
  ctx: CanvasRenderingContext2D,
  states: readonly StateNode[],
  opts: RenderOptions
): void {
  const active = new Set(opts.activeStateIds ?? []);
  const selectedId =
    opts.selectedElement?.kind === 'state' ? opts.selectedElement.id : null;

  for (const state of states) {
    ctx.save();
    const isActive = active.has(state.id);
    const isSelected = selectedId === state.id || opts.transitionStartId === state.id;

    ctx.beginPath();
    ctx.arc(state.x, state.y, STATE_RADIUS, 0, Math.PI * 2);
    if (isActive) {
      ctx.fillStyle = SIGNAL;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
    } else if (isSelected) {
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
    } else {
      ctx.fillStyle = SURFACE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.75;
    }
    ctx.fill();
    ctx.stroke();

    const textColor = isActive || isSelected ? SURFACE : INK;

    if (state.isFinal) {
      ctx.beginPath();
      ctx.arc(state.x, state.y, STATE_RADIUS - 5, 0, Math.PI * 2);
      ctx.strokeStyle = textColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const fontSize = state.name.length > 6 ? 11 : 13;
    ctx.fillStyle = textColor;
    ctx.font = `700 ${fontSize}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.name, state.x, state.y + 0.5, STATE_RADIUS * 1.7);

    if (state.isInitial) {
      drawLineArrow(
        ctx,
        state.x - STATE_RADIUS - 32,
        state.y,
        state.x - STATE_RADIUS,
        state.y,
        isActive ? SIGNAL : INK
      );
    }

    ctx.restore();
  }
}

function drawLineArrow(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  color: string
): void {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
  drawArrowhead(ctx, toX, toY, angle);
  ctx.restore();
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number
): void {
  const headLen = 9;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(
    x - headLen * Math.cos(angle - Math.PI / 6),
    y - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x - headLen * Math.cos(angle + Math.PI / 6),
    y - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

export function exportAutomatonToPngDataUrl(
  automaton: Automaton,
  padding = 28,
  scale = 2
): string | null {
  const bounds = computeAutomatonBounds(automaton);
  if (!bounds) return null;

  const logicalW = Math.ceil(bounds.maxX - bounds.minX + padding * 2);
  const logicalH = Math.ceil(bounds.maxY - bounds.minY + padding * 2);

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  renderAutomaton(ctx, automaton, {
    width: logicalW,
    height: logicalH,
    viewport: {
      offsetX: padding - bounds.minX,
      offsetY: padding - bounds.minY,
      zoom: 1,
    },
    showGrid: false,
    backgroundColor: '#ffffff',
  });

  return canvas.toDataURL('image/png');
}

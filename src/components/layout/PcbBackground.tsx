import { useEffect, useRef } from 'react';

/*
 * Animated PCB background.
 *
 * - A procedural circuit board (chips, buses of traces routed at 0/45/90°,
 *   pads, vias, small SMD parts) is generated for the viewport and painted
 *   once on a static canvas.
 * - A second canvas, redrawn every frame, carries the "electricity": pulses
 *   running along the traces. The traces under the cursor light up and new
 *   pulses are emitted from where the cursor passes, so the current follows
 *   it. A click / tap sends a burst.
 * - Colours come from the theme CSS variables and update live.
 */

const GRID = 26; // css px between routing nodes
const BUCKET = 80; // spatial index cell (css px)
const SAMPLE_STEP = 18; // trace sampling for the spatial index
const SPOT_R = 170; // cursor halo radius
const SPAWN_R = 110; // traces closer than this to the cursor emit pulses
const MAX_PULSES = 70;
const MAX_AMBIENT = 14;

// 8 directions: E, SE, S, SW, W, NW, N, NE
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

type RGB = [number, number, number];
type PadKind = 0 | 1 | 2; // none | pad | via

interface Trace {
  xs: Float32Array;
  ys: Float32Array;
  cum: Float32Array;
  len: number;
  start: PadKind;
  end: PadKind;
}

interface Chip {
  x: number;
  y: number;
  w: number;
  h: number;
  pins: { x0: number; y0: number; x1: number; y1: number }[];
}

interface Part {
  x: number;
  y: number;
  vertical: boolean;
}

interface Board {
  w: number;
  h: number;
  traces: Trace[];
  chips: Chip[];
  parts: Part[];
  vias: { x: number; y: number }[];
  /** bucket key -> flat [traceIndex, distanceAlong, ...] */
  buckets: Map<number, number[]>;
  bucketCols: number;
}

interface Pulse {
  trace: number;
  d: number;
  dir: 1 | -1;
  speed: number;
  len: number;
  color: 0 | 1;
  ambient: boolean;
}

interface Flash {
  x: number;
  y: number;
  t: number;
  color: 0 | 1;
}

/** Mask that keeps `center` opacity in the middle of the viewport. */
const CONTENT_MASK = (center: number) =>
  `radial-gradient(ellipse 60vw 75vh at 50vw 50vh, rgba(0,0,0,${center}) 35%, #000 100%)`;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));

/* ------------------------------------------------------------------ */
/* Board generation                                                     */
/* ------------------------------------------------------------------ */

function generateBoard(w: number, h: number): Board {
  const cols = Math.ceil(w / GRID) + 1;
  const rows = Math.ceil(h / GRID) + 1;
  const ox = (w - (cols - 1) * GRID) / 2;
  const oy = (h - (rows - 1) * GRID) / 2;
  // Occupancy on a doubled grid: nodes at even coords, the middle of each
  // step (incl. diagonals, so crossing diagonals collide) at odd coords.
  const OW = cols * 2 + 1;
  const occ = new Uint8Array(OW * (rows * 2 + 1));
  const isFree = (c: number, r: number) =>
    c >= 0 && r >= 0 && c < cols && r < rows && !occ[r * 2 * OW + c * 2];
  const midFree = (c: number, r: number, dir: number) =>
    !occ[(r * 2 + DY[dir]) * OW + c * 2 + DX[dir]];
  const markNode = (c: number, r: number) => (occ[r * 2 * OW + c * 2] = 1);
  const markMid = (c: number, r: number, dir: number) =>
    (occ[(r * 2 + DY[dir]) * OW + c * 2 + DX[dir]] = 1);
  const px = (c: number) => ox + c * GRID;
  const py = (r: number) => oy + r * GRID;

  const traces: Trace[] = [];
  const chips: Chip[] = [];
  const parts: Part[] = [];
  const vias: { x: number; y: number }[] = [];

  const commit = (nodes: number[], start: PadKind) => {
    // nodes: flat [c, r, c, r...]; keep only the corners of the polyline.
    const xs: number[] = [];
    const ys: number[] = [];
    const n = nodes.length / 2;
    for (let i = 0; i < n; i++) {
      const c = nodes[i * 2];
      const r = nodes[i * 2 + 1];
      if (i > 0 && i < n - 1) {
        const ax = c - nodes[i * 2 - 2];
        const ay = r - nodes[i * 2 - 1];
        const bx = nodes[i * 2 + 2] - c;
        const by = nodes[i * 2 + 3] - r;
        if (ax === bx && ay === by) continue;
      }
      xs.push(px(c));
      ys.push(py(r));
    }
    const cum = new Float32Array(xs.length);
    for (let i = 1; i < xs.length; i++)
      cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    const roll = Math.random();
    traces.push({
      xs: Float32Array.from(xs),
      ys: Float32Array.from(ys),
      cum,
      len: cum[cum.length - 1],
      start,
      end: roll < 0.6 ? 1 : roll < 0.85 ? 2 : 0,
    });
  };

  /** Route parallel lanes that share the same turn plan. */
  const routeBus = (
    starts: [number, number][],
    dir0: number,
    steps: number,
    startPad: PadKind,
    minSteps = 3
  ) => {
    const turns: number[] = [];
    let heading = 0;
    let last = -3;
    for (let i = 0; i < steps; i++) {
      let t = 0;
      if (i > 1 && i - last > 2 && Math.random() < 0.2) {
        t = Math.random() < 0.5 ? -1 : 1;
        if (Math.abs(heading + t) > 2) t = -t;
        heading += t;
        last = i;
      }
      turns.push(t);
    }
    for (const [sc, sr] of starts) {
      if (!isFree(sc, sr)) continue;
      const nodes = [sc, sr];
      let c = sc;
      let r = sr;
      let dir = dir0;
      for (let i = 0; i < steps; i++) {
        dir = (dir + turns[i] + 8) % 8;
        const nc = c + DX[dir];
        const nr = r + DY[dir];
        if (!isFree(nc, nr) || !midFree(c, r, dir)) break;
        nodes.push(nc, nr);
        c = nc;
        r = nr;
      }
      if (nodes.length / 2 - 1 < minSteps) continue;
      for (let i = 0; i < nodes.length; i += 2) {
        markNode(nodes[i], nodes[i + 1]);
        if (i > 0) {
          const ddx = nodes[i] - nodes[i - 2];
          const ddy = nodes[i + 1] - nodes[i - 1];
          const d = DX.findIndex((v, k) => v === ddx && DY[k] === ddy);
          markMid(nodes[i - 2], nodes[i - 1], d);
        }
      }
      commit(nodes, startPad);
    }
  };

  const area = cols * rows;

  // 1. Chips, with their pins routed outwards as buses.
  const chipCount = Math.max(1, Math.min(6, Math.round(area / 380)));
  for (let k = 0, tries = 0; k < chipCount && tries < 60; tries++) {
    const cw = randInt(3, 6);
    const ch = randInt(2, 4);
    const c0 = randInt(3, Math.max(3, cols - cw - 4));
    const r0 = randInt(3, Math.max(3, rows - ch - 4));
    let ok = true;
    for (let r = r0 - 2; r <= r0 + ch + 2 && ok; r++)
      for (let c = c0 - 2; c <= c0 + cw + 2 && ok; c++)
        if (!isFree(c, r)) ok = false;
    if (!ok) continue;
    for (let r = r0; r <= r0 + ch; r++)
      for (let c = c0; c <= c0 + cw; c++) markNode(c, r);
    const chip: Chip = {
      x: px(c0) - GRID * 0.35,
      y: py(r0) - GRID * 0.35,
      w: cw * GRID + GRID * 0.7,
      h: ch * GRID + GRID * 0.7,
      pins: [],
    };
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    const top: [number, number][] = [];
    const bottom: [number, number][] = [];
    for (let r = r0; r <= r0 + ch; r++) {
      left.push([c0 - 1, r]);
      right.push([c0 + cw + 1, r]);
    }
    for (let c = c0 + 1; c < c0 + cw; c++) {
      top.push([c, r0 - 1]);
      bottom.push([c, r0 + ch + 1]);
    }
    const sides: [[number, number][], number][] = [
      [left, 4],
      [right, 0],
      [top, 6],
      [bottom, 2],
    ];
    for (const [pins, dir] of sides) {
      for (const [c, r] of pins) {
        chip.pins.push({
          x0: px(c) - DX[dir] * GRID * 0.65,
          y0: py(r) - DY[dir] * GRID * 0.65,
          x1: px(c),
          y1: py(r),
        });
      }
      routeBus(pins, dir, randInt(6, 22), 0, 1);
    }
    chips.push(chip);
    k++;
  }

  // 2. Free buses filling the board.
  const attempts = Math.round(area / 5);
  for (let i = 0; i < attempts; i++) {
    const c = randInt(0, cols - 1);
    const r = randInt(0, rows - 1);
    if (!isFree(c, r)) continue;
    const dir = randInt(0, 3) * 2; // cardinal start
    const roll = Math.random();
    const lanes = roll < 0.45 ? 1 : roll < 0.7 ? 2 : roll < 0.88 ? 3 : 4;
    const pc = DX[(dir + 2) % 8];
    const pr = DY[(dir + 2) % 8];
    const starts: [number, number][] = [];
    for (let k = 0; k < lanes; k++) starts.push([c + pc * k, r + pr * k]);
    routeBus(starts, dir, randInt(4, 18), Math.random() < 0.7 ? 1 : 2);
  }

  // 3. Small SMD parts and lone vias in what is left.
  for (let i = 0; i < area / 60; i++) {
    const c = randInt(1, cols - 3);
    const r = randInt(1, rows - 3);
    const vertical = Math.random() < 0.5;
    const c2 = vertical ? c : c + 1;
    const r2 = vertical ? r + 1 : r;
    if (!isFree(c, r) || !isFree(c2, r2)) continue;
    markNode(c, r);
    markNode(c2, r2);
    parts.push({ x: px(c), y: py(r), vertical });
  }
  for (let i = 0; i < area / 40; i++) {
    const c = randInt(0, cols - 1);
    const r = randInt(0, rows - 1);
    if (!isFree(c, r)) continue;
    markNode(c, r);
    vias.push({ x: px(c), y: py(r) });
  }

  // Spatial index of points sampled along the traces.
  const bucketCols = Math.ceil(w / BUCKET) + 1;
  const buckets = new Map<number, number[]>();
  traces.forEach((t, ti) => {
    for (let d = 0; d <= t.len; d += SAMPLE_STEP) {
      const [x, y] = pointAt(t, d);
      const key = Math.floor(y / BUCKET) * bucketCols + Math.floor(x / BUCKET);
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = []));
      list.push(ti, d);
    }
  });

  return { w, h, traces, chips, parts, vias, buckets, bucketCols };
}

function pointAt(t: Trace, d: number): [number, number] {
  if (d <= 0) return [t.xs[0], t.ys[0]];
  const last = t.xs.length - 1;
  if (d >= t.len) return [t.xs[last], t.ys[last]];
  let i = 1;
  while (i < last && t.cum[i] < d) i++;
  const seg = t.cum[i] - t.cum[i - 1] || 1;
  const k = (d - t.cum[i - 1]) / seg;
  return [
    t.xs[i - 1] + (t.xs[i] - t.xs[i - 1]) * k,
    t.ys[i - 1] + (t.ys[i] - t.ys[i - 1]) * k,
  ];
}

/* ------------------------------------------------------------------ */
/* Colours                                                              */
/* ------------------------------------------------------------------ */

let probe: CanvasRenderingContext2D | null = null;
function cssColorToRgb(value: string, fallback: RGB): RGB {
  if (!value) return fallback;
  if (!probe) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    probe = c.getContext('2d', { willReadFrequently: true });
  }
  if (!probe) return fallback;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = value; // invalid values are ignored by the canvas
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

interface Palette {
  primary: RGB;
  secondary: RGB;
  dark: boolean;
  key: string;
}

function readPalette(): Palette {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const primary = cssColorToRgb(
    cs.getPropertyValue('--primary-main').trim(),
    [29, 140, 248]
  );
  // Pulses alternate between primary and its neighbouring-hue accent.
  const secondary = cssColorToRgb(
    cs.getPropertyValue('--accent-main').trim(),
    [164, 105, 230]
  );
  const dark = root.classList.contains('dark');
  return {
    primary,
    secondary,
    dark,
    key: `${primary}|${secondary}|${dark}`,
  };
}

const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

function traceBoard(
  ctx: CanvasRenderingContext2D,
  board: Board,
  only?: Set<number>
) {
  ctx.beginPath();
  board.traces.forEach((t, i) => {
    if (only && !only.has(i)) return;
    ctx.moveTo(t.xs[0], t.ys[0]);
    for (let k = 1; k < t.xs.length; k++) ctx.lineTo(t.xs[k], t.ys[k]);
  });
}

function padsPath(
  ctx: CanvasRenderingContext2D,
  board: Board,
  kind: PadKind,
  only?: Set<number>
) {
  const r = kind === 1 ? 3.4 : 2.2;
  ctx.beginPath();
  board.traces.forEach((t, i) => {
    if (only && !only.has(i)) return;
    const last = t.xs.length - 1;
    if (t.start === kind) {
      ctx.moveTo(t.xs[0] + r, t.ys[0]);
      ctx.arc(t.xs[0], t.ys[0], r, 0, Math.PI * 2);
    }
    if (t.end === kind) {
      ctx.moveTo(t.xs[last] + r, t.ys[last]);
      ctx.arc(t.xs[last], t.ys[last], r, 0, Math.PI * 2);
    }
  });
}

function drawStatic(
  ctx: CanvasRenderingContext2D,
  board: Board,
  pal: Palette,
  dpr: number
) {
  const a = pal.dark ? 0.15 : 0.18;
  const c = pal.primary;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, board.w, board.h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Chips
  for (const chip of board.chips) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rgba(c, a * 1.1);
    ctx.beginPath();
    for (const p of chip.pins) {
      ctx.moveTo(p.x0, p.y0);
      ctx.lineTo(p.x1, p.y1);
    }
    ctx.stroke();
    ctx.fillStyle = rgba(c, a * 0.45);
    ctx.strokeStyle = rgba(c, a * 1.4);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(chip.x, chip.y, chip.w, chip.h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(c, a * 1.4);
    ctx.beginPath();
    ctx.arc(chip.x + 7, chip.y + 7, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traces
  ctx.strokeStyle = rgba(c, a);
  ctx.lineWidth = 1.6;
  traceBoard(ctx, board);
  ctx.stroke();

  // Pads (rings) and vias (dots)
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = rgba(c, a * 1.3);
  ctx.fillStyle = pal.dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.6)';
  padsPath(ctx, board, 1);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgba(c, a * 1.3);
  padsPath(ctx, board, 2);
  ctx.fill();

  // Lone vias
  ctx.beginPath();
  for (const v of board.vias) {
    ctx.moveTo(v.x + 2.6, v.y);
    ctx.arc(v.x, v.y, 2.6, 0, Math.PI * 2);
  }
  ctx.strokeStyle = rgba(c, a * 0.9);
  ctx.lineWidth = 1;
  ctx.stroke();

  // SMD parts: two pads and a body
  for (const p of board.parts) {
    const bw = p.vertical ? 9 : GRID + 8;
    const bh = p.vertical ? GRID + 8 : 9;
    ctx.fillStyle = rgba(c, a * 0.5);
    ctx.beginPath();
    ctx.roundRect(
      p.x - (p.vertical ? 4.5 : 4),
      p.y - (p.vertical ? 4 : 4.5),
      bw,
      bh,
      2
    );
    ctx.fill();
    ctx.fillStyle = rgba(c, a * 1.3);
    const x2 = p.vertical ? p.x : p.x + GRID;
    const y2 = p.vertical ? p.y + GRID : p.y;
    ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
    ctx.fillRect(x2 - 3.5, y2 - 3.5, 7, 7);
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                            */
/* ------------------------------------------------------------------ */

export default function PcbBackground() {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const base = baseRef.current;
    const fx = fxRef.current;
    if (!base || !fx) return;
    const bctx = base.getContext('2d');
    const ctx = fx.getContext('2d');
    if (!bctx || !ctx) return;

    const reducedMotion = !!window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let board: Board;
    let pal = readPalette();
    let dpr = 1;
    const pulses: Pulse[] = [];
    const flashes: Flash[] = [];
    const pointer = { x: -9999, y: -9999, active: false, lastMove: 0 };
    let spot = 0; // halo intensity, eased
    let moved = 0; // px travelled since the last emitted pulse
    let ambientTimer = 0;
    let raf = 0;
    let running = false;
    let last = performance.now();
    let frame = 0;

    const build = () => {
      const w = window.innerWidth;
      // A bit taller than the viewport so mobile URL-bar resizes don't
      // reveal an empty strip or force a regeneration.
      const h = window.innerHeight + 140;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      for (const c of [base, fx]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
      }
      board = generateBoard(w, h);
      pulses.length = 0;
      flashes.length = 0;
      drawStatic(bctx, board, pal, dpr);
    };

    /* ---- pulses ---- */
    const spawnNear = (x: number, y: number, count: number) => {
      const bc = Math.floor(x / BUCKET);
      const br = Math.floor(y / BUCKET);
      const cand: number[] = [];
      for (let r = br - 1; r <= br + 1; r++)
        for (let c = bc - 1; c <= bc + 1; c++) {
          const list = board.buckets.get(r * board.bucketCols + c);
          if (!list) continue;
          for (let i = 0; i < list.length; i += 2) {
            const t = board.traces[list[i]];
            const [tx, ty] = pointAt(t, list[i + 1]);
            if ((tx - x) ** 2 + (ty - y) ** 2 < SPAWN_R * SPAWN_R)
              cand.push(list[i], list[i + 1]);
          }
        }
      if (!cand.length) return;
      for (let n = 0; n < count && pulses.length < MAX_PULSES; n++) {
        const k = Math.floor(Math.random() * (cand.length / 2)) * 2;
        const ti = cand[k];
        const d = cand[k + 1];
        const t = board.traces[ti];
        // Run away from the cursor: the current spreads from it.
        const [ax, ay] = pointAt(t, d + 6);
        const [bx, by] = pointAt(t, d - 6);
        const dir: 1 | -1 =
          (ax - x) ** 2 + (ay - y) ** 2 >= (bx - x) ** 2 + (by - y) ** 2
            ? 1
            : -1;
        pulses.push({
          trace: ti,
          d,
          dir,
          speed: rand(190, 330),
          len: rand(36, 70),
          color: Math.random() < 0.6 ? 0 : 1,
          ambient: false,
        });
      }
    };

    const spawnAmbient = () => {
      if (!board.traces.length) return;
      let ambient = 0;
      for (const p of pulses) if (p.ambient) ambient++;
      if (ambient >= MAX_AMBIENT || pulses.length >= MAX_PULSES) return;
      const ti = Math.floor(Math.random() * board.traces.length);
      const t = board.traces[ti];
      if (t.len < GRID * 3) return;
      const forward = Math.random() < 0.5;
      pulses.push({
        trace: ti,
        d: forward ? 0 : t.len,
        dir: forward ? 1 : -1,
        speed: rand(70, 140),
        len: rand(30, 60),
        color: Math.random() < 0.75 ? 0 : 1,
        ambient: true,
      });
    };

    /* ---- frame ---- */
    const render = (dt: number) => {
      const { primary, secondary, dark } = pal;
      const cols: [RGB, RGB] = [primary, secondary];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, board.w, board.h);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Cursor halo: traces near the pointer light up, fading with distance.
      const targetSpot = pointer.active ? 1 : 0;
      spot += (targetSpot - spot) * Math.min(1, dt * 6);
      if (spot > 0.01) {
        const near = new Set<number>();
        const bc = Math.floor(pointer.x / BUCKET);
        const br = Math.floor(pointer.y / BUCKET);
        const reach = Math.ceil(SPOT_R / BUCKET);
        for (let r = br - reach; r <= br + reach; r++)
          for (let c = bc - reach; c <= bc + reach; c++) {
            const list = board.buckets.get(r * board.bucketCols + c);
            if (list)
              for (let i = 0; i < list.length; i += 2) near.add(list[i]);
          }
        if (near.size) {
          const g = ctx.createRadialGradient(
            pointer.x,
            pointer.y,
            0,
            pointer.x,
            pointer.y,
            SPOT_R
          );
          const peak = (dark ? 0.75 : 0.65) * spot;
          g.addColorStop(0, rgba(primary, peak));
          g.addColorStop(0.55, rgba(primary, peak * 0.35));
          g.addColorStop(1, rgba(primary, 0));
          ctx.strokeStyle = g;
          ctx.fillStyle = g;
          ctx.lineWidth = 1.8;
          traceBoard(ctx, board, near);
          ctx.stroke();
          ctx.lineWidth = 1.4;
          padsPath(ctx, board, 1, near);
          ctx.stroke();
          padsPath(ctx, board, 2, near);
          ctx.fill();
        }
      }

      // Pulses
      if (dark) ctx.globalCompositeOperation = 'lighter';
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        const t = board.traces[p.trace];
        p.d += p.speed * dt * p.dir;
        const tail = p.d - p.len * p.dir;
        const doneFwd = p.dir === 1 && tail >= t.len;
        const doneBack = p.dir === -1 && tail <= 0;
        if (doneFwd || doneBack) {
          const endKind = p.dir === 1 ? t.end : t.start;
          if (endKind) {
            const [ex, ey] = pointAt(t, p.dir === 1 ? t.len : 0);
            flashes.push({ x: ex, y: ey, t: 0, color: p.color });
          }
          pulses.splice(i, 1);
          continue;
        }
        const c = cols[p.color];
        // Fading tail drawn as a few segments of growing opacity.
        const N = 7;
        let [lx, ly] = pointAt(t, tail);
        for (let s = 1; s <= N; s++) {
          const [x, y] = pointAt(t, tail + (p.d - tail) * (s / N));
          ctx.strokeStyle = rgba(c, (s / N) * 0.9);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(x, y);
          ctx.stroke();
          lx = x;
          ly = y;
        }
        const head = Math.min(Math.max(p.d, 0), t.len);
        const [hx, hy] = pointAt(t, head);
        ctx.fillStyle = rgba(c, 0.28);
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.9)' : rgba(c, 1);
        ctx.beginPath();
        ctx.arc(hx, hy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pad flashes when a pulse reaches the end of its trace
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.t += dt * 2.2;
        if (f.t >= 1) {
          flashes.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = rgba(cols[f.color], (1 - f.t) * 0.8);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 3 + f.t * 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      // Idle (only ambient pulses): ~30 fps is plenty.
      const idle =
        !pointer.active && spot < 0.01 && now - pointer.lastMove > 1500;
      frame++;
      if (idle && frame % 2) return;
      last = now;

      ambientTimer -= dt;
      if (ambientTimer <= 0) {
        spawnAmbient();
        ambientTimer = rand(0.25, 0.6);
      }
      if (pointer.active && moved > 26) {
        const n = Math.min(3, Math.floor(moved / 26));
        spawnNear(pointer.x, pointer.y, n);
        moved = 0;
      }
      render(dt);
    };

    const start = () => {
      if (running || reducedMotion) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    /* ---- events ---- */
    const onMove = (e: PointerEvent) => {
      if (pointer.active)
        moved += Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      pointer.lastMove = performance.now();
    };
    const onDown = (e: PointerEvent) => {
      onMove(e);
      if (!reducedMotion) spawnNear(e.clientX, e.clientY, 10);
    };
    const onLeave = () => {
      pointer.active = false;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') pointer.active = false;
    };

    let resizeTimer = 0;
    let builtW = window.innerWidth;
    let builtH = window.innerHeight;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Ignore small height-only changes (mobile URL bar).
        if (w === builtW && Math.abs(h - builtH) < 140) return;
        builtW = w;
        builtH = h;
        build();
      }, 150);
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    let themeRaf = 0;
    const themeObserver = new MutationObserver(() => {
      cancelAnimationFrame(themeRaf);
      themeRaf = requestAnimationFrame(() => {
        const next = readPalette();
        if (next.key === pal.key) return;
        pal = next;
        drawStatic(bctx, board, pal, dpr);
      });
    });

    build();
    start();

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('blur', onLeave);
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme', 'data-bg'],
    });

    return () => {
      stop();
      clearTimeout(resizeTimer);
      cancelAnimationFrame(themeRaf);
      themeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('blur', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <>
      <div
        className="bg-fade-in fixed inset-0 -z-10 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(60rem 40rem at 0% 0%, color-mix(in oklch, var(--primary-main) 16%, transparent), transparent 70%),' +
            'radial-gradient(50rem 40rem at 100% 100%, color-mix(in oklch, var(--accent-main) 14%, transparent), transparent 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="bg-fade-in fixed left-0 top-0 -z-10 pointer-events-none select-none"
        style={{ contain: 'strict', width: '100vw', height: '100lvh' }}
      >
        {/* The circuit fades behind the content column (centre) and stays
            vivid on the sides; the electricity is dimmed less. */}
        <canvas
          ref={baseRef}
          className="absolute left-0 top-0"
          style={{ maskImage: CONTENT_MASK(0.35) }}
        />
        <canvas
          ref={fxRef}
          className="absolute left-0 top-0"
          style={{ maskImage: CONTENT_MASK(0.7) }}
        />
      </div>
    </>
  );
}

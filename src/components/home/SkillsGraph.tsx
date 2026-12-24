import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import {
  FileBraces,
  Globe,
  Container,
  Wrench,
  Cpu,
  LayoutGrid,
  CircuitBoard,
} from 'lucide-react';
import { skills } from '../../data/skillsList';
import {
  SKILL_DOMAINS,
  SKILL_LINKS,
  SKILL_PROFILES,
  type SkillProfile,
} from '../../data/skillGraph';
import { getTechImage } from '../../utils/techImage';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../lib/utils';

/*
 * Bubble graph of the skills: one bubble per domain containing its
 * technologies, with links between technologies that are really related.
 * Layout = a tiny position-based simulation (domain bubbles repel each other,
 * techs stay inside their bubble, links gently pull related techs together).
 * Hover / focus a tech to highlight its links; drag a tech to move it — its
 * bubble follows when pulled against its edge.
 */

const DOMAIN_ICONS: Record<string, ReactNode> = {
  Programming: <FileBraces />,
  Web: <Globe />,
  DevOps: <Container />,
  Tools: <Wrench />,
  Hardware_And_Graphics: <Cpu />,
};

const PROFILES: { key: SkillProfile; icon: ReactNode }[] = [
  { key: 'all', icon: <LayoutGrid /> },
  { key: 'web', icon: <Globe /> },
  { key: 'devops', icon: <Container /> },
  { key: 'embedded', icon: <CircuitBoard /> },
];

// Bubble anchors (fraction of the box), same order as SKILL_DOMAINS.
const ANCHORS: [number, number][] = [
  [0.5, 0.5],
  [0.2, 0.26],
  [0.8, 0.26],
  [0.8, 0.76],
  [0.2, 0.76],
];

const LABEL_SPACE = 26; // room above each bubble for its label chip
const BUBBLE_GAP = 18;

interface GraphNode {
  name: string;
  negative: boolean;
  domain: number;
}
/** Techs shown for a profile, their links and adjacency (indices into nodes). */
interface Graph {
  nodes: GraphNode[];
  links: [number, number][];
  neighbours: Set<number>[];
}
interface SimNode extends GraphNode {
  x: number;
  y: number;
}
interface SimCluster {
  x: number;
  y: number;
  ax: number;
  ay: number;
  R: number;
  n: number;
}
interface Sim {
  W: number;
  H: number;
  r: number;
  graph: Graph;
  nodes: SimNode[];
  clusters: SimCluster[];
  links: [number, number][];
  dragged: number;
}

interface Layout {
  W: number;
  H: number;
  r: number;
  graph: Graph;
  nodes: { x: number; y: number }[];
  /** R = 0: domain with no tech in the current profile (hidden). */
  clusters: { x: number; y: number; R: number }[];
}

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

function boxHeight(W: number) {
  return Math.round(clamp(W * 0.86, 520, 680));
}

function buildGraph(profile: SkillProfile): Graph {
  const kept = profile === 'all' ? null : new Set(SKILL_PROFILES[profile]);
  const nodes = SKILL_DOMAINS.flatMap((d, domain) =>
    (skills[d.key] ?? [])
      .filter((s) => !kept || kept.has(s.name))
      .map((s) => ({ name: s.name, negative: s.negative, domain }))
  );
  const index = new Map(nodes.map((n, i) => [n.name, i]));
  const links = SKILL_LINKS.filter(
    ([a, b]) => index.has(a) && index.has(b)
  ).map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]);
  const neighbours = nodes.map(() => new Set<number>());
  for (const [a, b] of links) {
    neighbours[a].add(b);
    neighbours[b].add(a);
  }
  return { nodes, links, neighbours };
}

/**
 * Builds the simulation for a graph. With `prev` (profile change), techs and
 * bubbles still shown start from where they were so the caller can animate
 * the transition; otherwise the layout is settled right away.
 */
function createSim(W: number, graph: Graph, prev?: Sim): Sim {
  const H = boxHeight(W);
  const r = clamp(W / 32, 16, 23);
  const prevPos = new Map(prev?.nodes.map((n) => [n.name, n]));
  const nodes: SimNode[] = [];
  const clusters: SimCluster[] = SKILL_DOMAINS.map((_, i) => {
    const list = graph.nodes.filter((n) => n.domain === i);
    const R = list.length ? (r + 5) * Math.sqrt(list.length / 0.62) + 10 : 0;
    const ax = ANCHORS[i][0] * W;
    const ay = ANCHORS[i][1] * H;
    const old = prev?.clusters[i];
    const cx = old?.n ? old.x : ax;
    const cy = old?.n ? old.y : ay;
    // Sunflower spiral: an even, deterministic start inside the bubble.
    list.forEach((s, k) => {
      const p = prevPos.get(s.name);
      const a = k * 2.39996;
      const rad = (R - r - 8) * Math.sqrt((k + 0.5) / list.length);
      nodes.push({
        ...s,
        x: p ? p.x : cx + Math.cos(a) * rad,
        y: p ? p.y : cy + Math.sin(a) * rad,
      });
    });
    return { x: cx, y: cy, ax, ay, R, n: list.length };
  });
  const sim: Sim = {
    W,
    H,
    r,
    graph,
    nodes,
    clusters,
    links: graph.links,
    dragged: -1,
  };
  if (!prev) for (let i = 0; i < 320; i++) tick(sim);
  return sim;
}

function resizeSim(sim: Sim, W: number) {
  const H = boxHeight(W);
  const sx = W / sim.W;
  const sy = H / sim.H;
  sim.clusters.forEach((c, i) => {
    c.x *= sx;
    c.y *= sy;
    c.ax = ANCHORS[i][0] * W;
    c.ay = ANCHORS[i][1] * H;
  });
  sim.nodes.forEach((n) => {
    n.x *= sx;
    n.y *= sy;
  });
  sim.W = W;
  sim.H = H;
  for (let i = 0; i < 160; i++) tick(sim);
}

function tick(sim: Sim) {
  const { W, H, r, nodes, clusters, links, dragged } = sim;

  // Domain bubbles: back to their anchor, no overlap, inside the box.
  for (const c of clusters) {
    c.x += (c.ax - c.x) * 0.03;
    c.y += (c.ay - c.y) * 0.03;
  }
  for (let i = 0; i < clusters.length; i++)
    for (let j = i + 1; j < clusters.length; j++) {
      const a = clusters[i];
      const b = clusters[j];
      if (!a.n || !b.n) continue; // hidden (empty) bubble
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const min = a.R + b.R + BUBBLE_GAP + LABEL_SPACE * 0.4;
      if (d < min) {
        const push = (min - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  for (const c of clusters) {
    c.x = W > 2 * c.R ? clamp(c.x, c.R + 4, W - c.R - 4) : W / 2;
    c.y =
      H > 2 * c.R + LABEL_SPACE
        ? clamp(c.y, c.R + LABEL_SPACE, H - c.R - 4)
        : H / 2;
  }

  // Techs: towards their bubble centre…
  nodes.forEach((n, i) => {
    if (i === dragged) return;
    const c = clusters[n.domain];
    n.x += (c.x - n.x) * 0.012;
    n.y += (c.y - n.y) * 0.012;
  });
  // …related techs attract each other…
  for (const [ia, ib] of links) {
    const a = nodes[ia];
    const b = nodes[ib];
    const same = a.domain === b.domain;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const k = ((d - r * 2.6) * (same ? 0.03 : 0.004)) / d;
    if (ia !== dragged) {
      a.x += dx * k;
      a.y += dy * k;
    }
    if (ib !== dragged) {
      b.x -= dx * k;
      b.y -= dy * k;
    }
  }
  // …without overlapping…
  const min = r * 2 + 7;
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d >= min) continue;
      const push = (min - d) / (i === dragged || j === dragged ? 1 : 2);
      if (i !== dragged) {
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
      }
      if (j !== dragged) {
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  // …and inside their bubble (a dragged tech pulls its bubble instead).
  nodes.forEach((n, i) => {
    const c = clusters[n.domain];
    const dx = n.x - c.x;
    const dy = n.y - c.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const lim = c.R - r - 6;
    if (d <= lim) return;
    if (i === dragged) {
      c.x += (dx / d) * (d - lim);
      c.y += (dy / d) * (d - lim);
      c.ax = c.x;
      c.ay = c.y;
    } else {
      n.x = c.x + (dx / d) * lim;
      n.y = c.y + (dy / d) * lim;
    }
  });
}

const snapshot = (sim: Sim): Layout => ({
  W: sim.W,
  H: sim.H,
  r: sim.r,
  graph: sim.graph,
  nodes: sim.nodes.map((n) => ({ x: n.x, y: n.y })),
  clusters: sim.clusters.map((c) => ({ x: c.x, y: c.y, R: c.R })),
});

function InfoChip({
  node,
}: {
  node: { name: string; negative: boolean; domain: number };
}) {
  const color = SKILL_DOMAINS[node.domain].color;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs font-medium"
      style={{ borderColor: `color-mix(in oklch, ${color} 55%, transparent)` }}
    >
      <img
        src={getTechImage(node.name)}
        alt=""
        width={14}
        height={14}
        loading="lazy"
        className={cn(
          'size-3.5 object-contain',
          node.negative && 'img-negative'
        )}
      />
      {node.name}
    </span>
  );
}

export default function SkillsGraph({ className }: { className?: string }) {
  const { t } = useLanguage();
  const boxRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Sim | null>(null);
  const rafRef = useRef(0);
  const settleRef = useRef(0);
  const dragRef = useRef({ id: -1, sx: 0, sy: 0, moved: false });
  const [layout, setLayout] = useState<Layout | null>(null);
  const [hovered, setHovered] = useState<number>(-1);
  const [hoveredDomain, setHoveredDomain] = useState<number>(-1);
  const [profile, setProfile] = useState<SkillProfile>('all');

  // Techs of the selected profile (names, domains, adjacency).
  const profileGraph = useMemo(() => buildGraph(profile), [profile]);
  // Initial graph for the ResizeObserver (profile changes are handled below).
  const graphRef = useRef(profileGraph);

  // Animation loop: runs while dragging and a short while after.
  const animate = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const step = () => {
      const sim = simRef.current;
      if (!sim) return;
      tick(sim);
      tick(sim);
      setLayout(snapshot(sim));
      if (sim.dragged >= 0 || --settleRef.current > 0)
        rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(([entry]) => {
      const W = Math.round(entry.contentRect.width);
      if (W < 50) return;
      if (!simRef.current) simRef.current = createSim(W, graphRef.current);
      else if (simRef.current.W !== W) resizeSim(simRef.current, W);
      else return;
      setLayout(snapshot(simRef.current));
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Profile change: rebuild the simulation from the current positions and
  // let it settle on screen (techs slide to their new place).
  useEffect(() => {
    graphRef.current = profileGraph;
    const prev = simRef.current;
    if (!prev || prev.graph === profileGraph) return;
    simRef.current = createSim(prev.W, profileGraph, prev);
    dragRef.current.id = -1;
    setHovered(-1);
    setHoveredDomain(-1);
    settleRef.current = 140;
    animate();
  }, [profileGraph, animate]);

  /* ---- dragging ---- */
  const onPointerDown = (e: ReactPointerEvent, id: number) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const drag = dragRef.current;
    const sim = simRef.current;
    const box = boxRef.current;
    if (drag.id < 0 || !sim || !box) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5)
      return;
    if (!drag.moved) {
      drag.moved = true;
      sim.dragged = drag.id;
      animate();
    }
    const rect = box.getBoundingClientRect();
    const n = sim.nodes[drag.id];
    n.x = clamp(e.clientX - rect.left, sim.r, sim.W - sim.r);
    n.y = clamp(e.clientY - rect.top, sim.r, sim.H - sim.r);
  };
  const endDrag = () => {
    const sim = simRef.current;
    if (sim && sim.dragged >= 0) {
      sim.dragged = -1;
      settleRef.current = 50;
      animate();
    }
    dragRef.current.id = -1;
  };

  // Render from the layout's own graph: it always matches its positions,
  // even during the frame where the profile just changed.
  const graph = layout?.graph ?? profileGraph;
  const active = hovered < graph.nodes.length ? hovered : -1;
  const isLit = (i: number) =>
    active >= 0
      ? i === active || graph.neighbours[active].has(i)
      : hoveredDomain >= 0
        ? graph.nodes[i].domain === hoveredDomain
        : true;

  return (
    <div className={cn('w-full', className)}>
      <div
        role="group"
        aria-label={t.home.skills.profiles.label}
        className="mb-3 flex flex-wrap items-center justify-center gap-2"
      >
        {PROFILES.map(({ key, icon }) => {
          const selected = profile === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => setProfile(key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium shadow-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
                selected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-card text-foreground hover:bg-muted'
              )}
            >
              {icon}
              {t.home.skills.profiles[key]}
            </button>
          );
        })}
      </div>
      <div
        ref={boxRef}
        className="relative w-full select-none"
        style={{ height: layout?.H ?? 560 }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {layout && (
          <>
            <svg
              aria-hidden="true"
              className="absolute inset-0 overflow-visible"
              width={layout.W}
              height={layout.H}
            >
              {layout.clusters.map((c, i) => {
                if (!c.R) return null;
                const color = SKILL_DOMAINS[i].color;
                const dim =
                  (hoveredDomain >= 0 && hoveredDomain !== i) ||
                  (active >= 0 &&
                    graph.nodes[active].domain !== i &&
                    ![...graph.neighbours[active]].some(
                      (k) => graph.nodes[k].domain === i
                    ));
                return (
                  <circle
                    key={i}
                    cx={c.x}
                    cy={c.y}
                    r={c.R}
                    fill={color}
                    fillOpacity={dim ? 0.03 : 0.08}
                    stroke={color}
                    strokeOpacity={dim ? 0.15 : 0.45}
                    strokeWidth={1.5}
                    className="transition-[fill-opacity,stroke-opacity] duration-300"
                  />
                );
              })}
              {graph.links.map(([a, b], k) => {
                const p = layout.nodes[a];
                const q = layout.nodes[b];
                const mx = (p.x + q.x) / 2;
                const my = (p.y + q.y) / 2;
                const dx = q.x - p.x;
                const dy = q.y - p.y;
                // Slight curve so links don't hide behind icons.
                const cx = mx - dy * 0.12;
                const cy = my + dx * 0.12;
                const lit = active >= 0 && (a === active || b === active);
                const cross = graph.nodes[a].domain !== graph.nodes[b].domain;
                return (
                  <path
                    key={k}
                    d={`M${p.x},${p.y} Q${cx},${cy} ${q.x},${q.y}`}
                    fill="none"
                    className={cn(
                      'transition-[stroke-opacity] duration-300',
                      lit && 'skill-link-active'
                    )}
                    stroke={
                      lit ? 'var(--primary-ink)' : 'var(--muted-foreground)'
                    }
                    strokeOpacity={lit ? 0.95 : active >= 0 ? 0.08 : 0.32}
                    strokeWidth={lit ? 2.2 : 1.2}
                    strokeDasharray={lit ? '6 6' : cross ? '3 5' : undefined}
                  />
                );
              })}
            </svg>

            {/* Domain labels */}
            {layout.clusters.map((c, i) => {
              const d = SKILL_DOMAINS[i];
              if (!c.R) return null;
              return (
                <button
                  key={d.key}
                  type="button"
                  onPointerEnter={() => setHoveredDomain(i)}
                  onPointerLeave={() => setHoveredDomain(-1)}
                  onFocus={() => setHoveredDomain(i)}
                  onBlur={() => setHoveredDomain(-1)}
                  className="absolute z-10 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-foreground shadow-sm [&_svg]:size-3.5"
                  style={{
                    left: c.x,
                    top: c.y - c.R,
                    borderColor: `color-mix(in oklch, ${d.color} 55%, transparent)`,
                  }}
                >
                  <span style={{ color: d.color }} className="inline-flex">
                    {DOMAIN_ICONS[d.key]}
                  </span>
                  {t.home.skills.categories[d.label]}
                </button>
              );
            })}

            {/* Techs */}
            {graph.nodes.map((n, i) => {
              const p = layout.nodes[i];
              const lit = isLit(i);
              const focus = i === active;
              // Only the hovered tech is named on the graph (neighbours are
              // listed in the info bar below: no overlapping labels).
              const showName = focus;
              return (
                <a
                  key={n.name}
                  href={`https://www.google.com/search?q=${encodeURIComponent(n.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${n.name} — ${t.home.skills.check_on_web}`}
                  draggable={false}
                  onClick={(e) => dragRef.current.moved && e.preventDefault()}
                  onPointerDown={(e) => onPointerDown(e, i)}
                  onPointerEnter={() => setHovered(i)}
                  onPointerLeave={() => setHovered(-1)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(-1)}
                  className={cn(
                    'group absolute flex items-center justify-center rounded-full border bg-card shadow-sm outline-none transition-[opacity,box-shadow,scale] duration-200 focus-visible:ring-2 focus-visible:ring-ring cursor-grab active:cursor-grabbing touch-none',
                    lit ? 'opacity-100' : 'opacity-25',
                    active >= 0 && lit && 'z-10',
                    focus && 'z-20 scale-110 shadow-md'
                  )}
                  style={{
                    left: p.x - layout.r,
                    top: p.y - layout.r,
                    width: layout.r * 2,
                    height: layout.r * 2,
                    borderColor: focus
                      ? SKILL_DOMAINS[n.domain].color
                      : undefined,
                  }}
                >
                  <img
                    src={getTechImage(n.name)}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className={cn(
                      'pointer-events-none object-contain',
                      n.negative && 'img-negative'
                    )}
                    style={{
                      width: layout.r * 1.25,
                      height: layout.r * 1.25,
                    }}
                  />
                  <span
                    className={cn(
                      'pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-1.5 py-0.5 text-[11px] font-medium text-popover-foreground shadow-sm transition-opacity duration-150',
                      showName ? 'opacity-100' : 'opacity-0'
                    )}
                  >
                    {n.name}
                  </span>
                </a>
              );
            })}
          </>
        )}
      </div>
      {/* Info bar: links of the hovered tech / techs of the hovered domain. */}
      <div
        aria-live="polite"
        className="mt-3 flex min-h-[4.25rem] flex-wrap content-center items-center justify-center gap-1.5 rounded-xl border bg-muted/40 px-3 py-2 text-center"
      >
        {active >= 0 ? (
          <>
            <span className="mr-1 text-sm font-semibold">
              {graph.nodes[active].name}
            </span>
            {graph.neighbours[active].size > 0 ? (
              <>
                <span className="mr-1 text-xs text-muted-foreground">
                  {t.home.skills.linked_to}
                </span>
                {[...graph.neighbours[active]]
                  .sort((a, b) =>
                    graph.nodes[a].name.localeCompare(graph.nodes[b].name)
                  )
                  .map((k) => (
                    <InfoChip key={k} node={graph.nodes[k]} />
                  ))}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">
                {t.home.skills.no_links}
              </span>
            )}
          </>
        ) : hoveredDomain >= 0 ? (
          graph.nodes
            .filter((n) => n.domain === hoveredDomain)
            .map((n) => <InfoChip key={n.name} node={n} />)
        ) : (
          <span className="text-xs text-muted-foreground">
            {t.home.skills.graph_hint}
          </span>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/*
 * Turns a model's (black) screen into a little code editor: a canvas texture
 * where a snippet is typed out in a loop, highlighted with the theme colours.
 */

const CODE = `; hello.asm — x86-64 Linux (NASM)
section .data
  msg db "Hi, I'm Quentin!", 10
  len equ $ - msg

section .text
  global _start
_start:
  mov rax, 1        ; sys_write
  mov rdi, 1        ; stdout
  lea rsi, [rel msg]
  mov rdx, len
  syscall
  mov rax, 60       ; sys_exit
  xor rdi, rdi
  syscall`;

const MNEMONICS =
  /^(mov|lea|xor|syscall|call|ret|push|pop|cmp|jmp|jnz|jz|inc|dec|add|sub)$/;
const REGISTERS = /^(r[a-d]x|r[sd]i|r[sb]p|r\d+|e[a-d]x)$/;
const DIRECTIVES = /^(section|global|db|dw|dd|dq|equ|rel)$/;
const W = 1024;
const H = 640;
const PAD_X = 96;
const TOP = 80;
const LINE_H = 35;
const CHARS_PER_SEC = 30;
const HOLD_SEC = 3.5;

function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return v || fallback;
}

type Token = { text: string; color: string };

function tokenize(line: string, c: Record<string, string>): Token[] {
  const comment = line.indexOf(';');
  const code = comment >= 0 ? line.slice(0, comment) : line;
  const tokens: Token[] = [];
  let last = 0;
  for (const m of code.matchAll(/"[^"]*"?|[\w.$]+:?/g)) {
    if (m.index! > last)
      tokens.push({ text: code.slice(last, m.index), color: c.text });
    const w = m[0];
    const color = w.startsWith('"')
      ? c.string
      : w.endsWith(':')
        ? c.label
        : /^\d/.test(w)
          ? c.number
          : MNEMONICS.test(w)
            ? c.keyword
            : REGISTERS.test(w)
              ? c.register
              : DIRECTIVES.test(w) || w.startsWith('.')
                ? c.directive
                : c.text;
    tokens.push({ text: w, color });
    last = m.index! + w.length;
  }
  if (last < code.length)
    tokens.push({ text: code.slice(last), color: c.text });
  if (comment >= 0)
    tokens.push({ text: line.slice(comment), color: c.comment });
  return tokens;
}
function draw(
  ctx: CanvasRenderingContext2D,
  visible: number,
  cursorOn: boolean
) {
  const c = {
    keyword: cssVar('--primary-main', '#7ee787'),
    register: cssVar('--secondary-main', '#a5d6ff'),
    directive: '#d2a8ff',
    label: '#ffa657',
    string: '#a5d6ff',
    number: '#f2cc60',
    comment: '#6e7681',
    text: '#d6dde6',
  };
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, W, H);
  // Title bar + tab
  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, W, 46);
  ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(26 + i * 24, 23, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(110, 8, 150, 38);
  ctx.fillStyle = c.keyword;
  ctx.fillRect(110, 8, 150, 3);
  ctx.font = '500 18px ui-monospace, Consolas, monospace';
  ctx.fillStyle = '#c9d1d9';
  ctx.textBaseline = 'middle';
  ctx.fillText('hello.asm', 136, 28);

  ctx.font = '600 26px ui-monospace, Consolas, "Courier New", monospace';
  const charW = ctx.measureText('M').width;
  let remaining = visible;
  let cursor = { x: PAD_X, y: TOP };
  CODE.split('\n').forEach((line, i) => {
    const y = TOP + i * LINE_H;
    ctx.fillStyle = '#484f58';
    ctx.textAlign = 'right';
    ctx.fillText(String(i + 1), PAD_X - 24, y);
    ctx.textAlign = 'left';
    if (remaining <= 0) return;
    const shown = line.slice(0, remaining);
    remaining -= line.length + 1;
    let x = PAD_X;
    let left = shown.length;
    for (const tok of tokenize(line, c)) {
      if (left <= 0) break;
      const part = tok.text.slice(0, left);
      ctx.fillStyle = tok.color;
      ctx.fillText(part, x, y);
      x += part.length * charW;
      left -= part.length;
    }
    cursor = { x, y };
  });
  if (cursorOn) {
    ctx.fillStyle = c.keyword;
    ctx.fillRect(cursor.x + 2, cursor.y - 13, 3, 26);
  }
}

/** Planar UVs over the two largest axes of the screen geometry. */
function planarUVs(
  geometry: THREE.BufferGeometry,
  flipU: boolean,
  flipV: boolean
) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  const axes = (['x', 'y', 'z'] as const)
    .map((a) => ({ a, s: size[a] }))
    .sort((p, q) => q.s - p.s);
  const [ua, va] = [axes[0].a, axes[1].a];
  const pos = geometry.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    let u = (p[ua] - box.min[ua]) / (size[ua] || 1);
    let v = (p[va] - box.min[va]) / (size[va] || 1);
    if (flipU) u = 1 - u;
    if (flipV) v = 1 - v;
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export interface ScreenOptions {
  /** Name of the screen material in the model. */
  material: string;
  flipU?: boolean;
  flipV?: boolean;
}

export default function ScreenTexture({
  scene,
  material,
  flipU = false,
  flipV = false,
}: ScreenOptions & { scene: THREE.Object3D }) {
  // Created lazily outside render and mutated every frame: kept in a ref.
  const res = useRef<{
    canvas: HTMLCanvasElement;
    texture: THREE.CanvasTexture;
  } | null>(null);
  const getRes = () => {
    if (!res.current) {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      res.current = { canvas, texture };
    }
    return res.current;
  };
  const state = useRef({ t: 0, lastKey: '' });

  useEffect(() => {
    const { canvas, texture } = getRes();
    const screenMat = new THREE.MeshBasicMaterial({
      map: texture,
      toneMapped: false,
    });
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material;
      if (mat?.name !== material) return;
      planarUVs(mesh.geometry, flipU, flipV);
      swapped.push([mesh, mesh.material]);
      mesh.material = screenMat;
    });
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx, 0, true);
      texture.needsUpdate = true;
    }
    return () => {
      // The GLTF scene is cached by drei: put the original material back.
      swapped.forEach(([mesh, mat]) => (mesh.material = mat));
      screenMat.dispose();
    };
  }, [scene, material, flipU, flipV]);

  useEffect(
    () => () => {
      res.current?.texture.dispose();
      res.current = null;
    },
    []
  );

  useFrame((_, delta) => {
    const s = state.current;
    s.t += Math.min(delta, 0.1);
    const typeTime = CODE.length / CHARS_PER_SEC;
    const cycle = s.t % (typeTime + HOLD_SEC);
    const visible = Math.min(CODE.length, Math.floor(cycle * CHARS_PER_SEC));
    const cursorOn = Math.floor(s.t * 2.2) % 2 === 0;
    const key = `${visible}|${cursorOn}`;
    if (key === s.lastKey) return; // redraw only when something changed
    s.lastKey = key;
    const { canvas, texture } = getRes();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    draw(ctx, visible, cursorOn);
    texture.needsUpdate = true;
  });

  return null;
}

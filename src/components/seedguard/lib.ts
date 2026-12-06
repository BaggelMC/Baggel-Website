// Small helpers shared by the SeedGuard visualizers.
import { useEffect, useState } from "react";

const U64 = 1n << 64n;

/** Java's String.hashCode(), which Minecraft uses for non-numeric seeds. */
function javaStringHash(s: string): bigint {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return BigInt(h);
}

/** Parses a seed the way the world creation screen does. */
export function parseSeed(input: string): bigint {
  const t = input.trim();
  if (t === "") return 0n;
  if (/^-?\d+$/.test(t)) return BigInt.asIntN(64, BigInt(t));
  return javaStringHash(t);
}

export interface HashedSeed {
  /** Full SHA-256 digest as hex (64 characters). */
  digest: string;
  /** The first 64 bits, read as a signed long: this is what the client receives. */
  sent: bigint;
}

/** SHA-256 over the seed's 8 little-endian bytes, truncated to its first 64 bits. */
export async function hashSeed(seed: bigint): Promise<HashedSeed> {
  const buf = new Uint8Array(8);
  let v = BigInt.asUintN(64, seed);
  for (let i = 0; i < 8; i++) {
    buf[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  const out = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  let sent = 0n;
  for (let i = 7; i >= 0; i--) sent = (sent << 8n) | BigInt(out[i]);
  return {
    digest: Array.from(out, (b) => b.toString(16).padStart(2, "0")).join(""),
    sent: BigInt.asIntN(64, sent),
  };
}

export function random64(): bigint {
  const a = crypto.getRandomValues(new Uint32Array(2));
  return BigInt.asIntN(64, (BigInt(a[0]) << 32n) | BigInt(a[1]));
}

export function random31(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
}

export const fmtLong = (n: bigint) => n.toString();

export const modU64 = (n: bigint) => ((n % U64) + U64) % U64;

/** 32-bit integer mixer, good enough for visual hashing. */
export function mix(...values: number[]): number {
  let h = 0x9e3779b9;
  for (const v of values) {
    h ^= v | 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function seedParts(seed: bigint): [number, number] {
  return [Number(BigInt.asIntN(32, seed)), Number(BigInt.asIntN(32, seed >> 32n))];
}

/** java.util.Random, enough of it to reproduce the End pillar shuffle. */
export class JavaRandom {
  private s: bigint;
  private static MASK = (1n << 48n) - 1n;

  constructor(seed: bigint) {
    this.s = (seed ^ 0x5deece66dn) & JavaRandom.MASK;
  }

  private next(bits: number): number {
    this.s = (this.s * 0x5deece66dn + 0xbn) & JavaRandom.MASK;
    return Number(BigInt.asIntN(32, this.s >> BigInt(48 - bits)));
  }

  nextInt(bound: number): number {
    let r = this.next(31);
    const m = bound - 1;
    if ((bound & m) === 0) return Number((BigInt(bound) * BigInt(r)) >> 31n);
    for (let u = r; ((u - (r = u % bound) + m) | 0) < 0; u = this.next(31));
    return r;
  }
}

export interface Pillar {
  x: number;
  z: number;
  radius: number;
  height: number;
  guarded: boolean;
}

/** The ten End pillars for a given 16-bit layout key (vanilla uses seed & 0xFFFF). */
export function pillarLayout(key: number): Pillar[] {
  const rng = new JavaRandom(BigInt(key));
  const order = Array.from({ length: 10 }, (_, i) => i);
  for (let i = order.length; i > 1; i--) {
    const j = rng.nextInt(i);
    [order[i - 1], order[j]] = [order[j], order[i - 1]];
  }
  return order.map((m, i) => {
    const a = 2 * (-Math.PI + (Math.PI / 10) * i);
    return {
      x: Math.floor(42 * Math.cos(a)),
      z: Math.floor(42 * Math.sin(a)),
      radius: 2 + Math.floor(m / 3),
      height: 76 + m * 3,
      guarded: m === 1 || m === 2,
    };
  });
}

let vanillaLayouts: Set<string> | null = null;

/** Heights in ring order, e.g. "94,79,...". True if some seed's vanilla layout looks exactly like this. */
export function isVanillaLayout(pillars: Pillar[]): boolean {
  if (!vanillaLayouts) {
    vanillaLayouts = new Set();
    for (let k = 0; k < 65536; k++) vanillaLayouts.add(pillarLayout(k).map((p) => p.height).join());
  }
  return vanillaLayouts.has(pillars.map((p) => p.height).join());
}

/** What SeedGuard does: two spikes with neighbouring heights trade crystal heights (103 wraps to 76). */
export function swapSpikes(pillars: Pillar[], m: number): Pillar[] {
  const a = 76 + 3 * m;
  const b = 76 + 3 * ((m + 1) % 10);
  return pillars.map((p) => (p.height === a ? { ...p, height: b } : p.height === b ? { ...p, height: a } : p));
}

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 0 → 1 over `duration` ms. */
export function useProgress(duration: number) {
  const instant = duration <= 0 || reducedMotion();
  const [p, setP] = useState(instant ? 1 : 0);
  useEffect(() => {
    if (instant) {
      setP(1);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const x = Math.min(1, (t - t0) / duration);
      setP(x);
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [duration, instant]);
  return p;
}

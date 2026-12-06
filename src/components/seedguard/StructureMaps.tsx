import { useEffect, useMemo, useRef, useState } from "react";
import { mix, parseSeed, random31, random64, seedParts } from "./lib";
import villageIcon from "@assets/seedguard/village.png?url";
import templeIcon from "@assets/seedguard/desert_temple.png?url";
import outpostIcon from "@assets/seedguard/outpost.png?url";
import "./viz.css";

const W = 64;
const H = 40;
const CELL = 10;

interface Kind {
  id: string;
  name: string;
  vanillaSalt: number;
  spacing: number;
  icon: string;
}

const KINDS: Kind[] = [
  { id: "village", name: "Dorf", vanillaSalt: 10387312, spacing: 14, icon: villageIcon },
  { id: "temple", name: "Wüstentempel", vanillaSalt: 14357617, spacing: 20, icon: templeIcon },
  { id: "outpost", name: "Plünderer-Außenposten", vanillaSalt: 165745296, spacing: 26, icon: outpostIcon },
];

type Salts = Record<string, number>;
const vanillaSalts = (): Salts => Object.fromEntries(KINDS.map((k) => [k.id, k.vanillaSalt]));
const randomSalts = (): Salts => Object.fromEntries(KINDS.map((k) => [k.id, 1_000_000 + (random31() % (2 ** 31 - 1_000_000))]));

const smooth = (t: number) => t * t * (3 - 2 * t);

function noise(lo: number, hi: number, x: number, z: number, octave: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const v = (dx: number, dz: number) => mix(lo, hi, ix + dx, iz + dz, octave) / 4294967296;
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const bottom = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return top + (bottom - top) * fz;
}

const TERRAIN = [
  { max: 0.4, color: "#2d4a68" },
  { max: 0.44, color: "#b9a574" },
  { max: 0.62, color: "#6a9450" },
  { max: 0.76, color: "#466c3e" },
  { max: 2, color: "#8c8782" },
];

function heightAt(lo: number, hi: number, x: number, z: number) {
  return (
    0.58 * noise(lo, hi, x / 11, z / 11, 1) +
    0.3 * noise(lo, hi, x / 5, z / 5, 2) +
    0.12 * noise(lo, hi, x / 2.4, z / 2.4, 3)
  );
}

interface Placed {
  kind: Kind;
  x: number;
  z: number;
}

/** One structure per region, nudged inside it by a hash of seed, region and salt. */
function place(seed: bigint, salts: Salts): Placed[] {
  const [lo, hi] = seedParts(seed);
  const out: Placed[] = [];
  for (const kind of KINDS) {
    const sp = kind.spacing;
    for (let rx = 0; rx * sp < W; rx++) {
      for (let rz = 0; rz * sp < H; rz++) {
        const h = mix(lo ^ salts[kind.id], hi, rx, rz);
        const x = rx * sp + 1 + (h % (sp - 2));
        const z = rz * sp + 1 + (mix(h, 7) % (sp - 2));
        if (x >= W - 1 || z >= H - 1) continue;
        if (heightAt(lo, hi, x, z) < 0.4) continue; // not in the ocean
        out.push({ kind, x, z });
      }
    }
  }
  return out;
}

type Icons = Record<string, HTMLImageElement>;

function draw(canvas: HTMLCanvasElement, seed: bigint, placed: Placed[], icons: Icons) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const [lo, hi] = seedParts(seed);
  for (let x = 0; x < W; x++) {
    for (let z = 0; z < H; z++) {
      const h = heightAt(lo, hi, x, z);
      ctx.fillStyle = (TERRAIN.find((t) => h < t.max) ?? TERRAIN[4]).color;
      ctx.fillRect(x * CELL, z * CELL, CELL, CELL);
    }
  }
  for (const { kind, x, z } of placed) {
    const img = icons[kind.id];
    if (!img) continue;
    // Pixel art drawn at a whole-number scale so it stays crisp: 8px icons ×4, 16px icons ×2.
    const size = img.width * (img.width <= 8 ? 4 : 2);
    ctx.drawImage(img, Math.round(x * CELL + CELL / 2 - size / 2), Math.round(z * CELL + CELL / 2 - size / 2), size, size);
  }
}

function useIcons(): Icons {
  const [icons, setIcons] = useState<Icons>({});
  useEffect(() => {
    let live = true;
    Promise.all(
      KINDS.map(
        (k) =>
          new Promise<[string, HTMLImageElement]>((resolve) => {
            const img = new Image();
            img.onload = () => resolve([k.id, img]);
            img.src = k.icon;
          }),
      ),
    ).then((entries) => live && setIcons(Object.fromEntries(entries)));
    return () => {
      live = false;
    };
  }, []);
  return icons;
}

function MapView({ title, seed, placed, icons }: { title: string; seed: bigint; placed: Placed[]; icons: Icons }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) draw(ref.current, seed, placed, icons);
  }, [seed, placed, icons]);
  return (
    <figure className="map">
      <figcaption>{title}</figcaption>
      <canvas
        ref={ref}
        width={W * CELL}
        height={H * CELL}
        role="img"
        aria-label={`Karte mit ${placed.length} Strukturen`}
      />
    </figure>
  );
}

export default function StructureMaps() {
  const [seedText, setSeedText] = useState("4617284905");
  const [guarded, setGuarded] = useState(false);
  // Each SeedGuard server rolls its own salts. Rolled on the client to keep SSR output stable.
  const [rolled, setRolled] = useState<[Salts, Salts]>(() => [vanillaSalts(), vanillaSalts()]);
  const reroll = () => setRolled([randomSalts(), randomSalts()]);

  useEffect(reroll, []);

  const seed = parseSeed(seedText);
  const vanilla = useMemo(vanillaSalts, []);
  const saltsA = guarded ? rolled[0] : vanilla;
  const saltsB = guarded ? rolled[1] : vanilla;

  const icons = useIcons();
  const placedA = useMemo(() => place(seed, saltsA), [seed, saltsA]);
  const placedB = useMemo(() => place(seed, saltsB), [seed, saltsB]);

  const same = placedA.filter((a) =>
    placedB.some((b) => b.kind.id === a.kind.id && b.x === a.x && b.z === a.z),
  ).length;

  return (
    <div className="viz">
      <div className="viz-controls">
        <label className="viz-field">
          <span>Seed beider Server</span>
          <input
            type="text"
            value={seedText}
            onChange={(e) => setSeedText(e.target.value)}
            spellCheck={false}
            aria-label="Seed beider Server"
          />
        </label>
        <div className="viz-field">
          <span>Struktur-Salts</span>
          <div className="viz-tabs" role="group" aria-label="Struktur-Salts">
            <button type="button" aria-pressed={!guarded} onClick={() => setGuarded(false)}>
              Vanilla
            </button>
            <button type="button" aria-pressed={guarded} onClick={() => setGuarded(true)}>
              SeedGuard
            </button>
          </div>
        </div>
        <button className="viz-btn" type="button" onClick={reroll} disabled={!guarded}>
          Neue Salts würfeln
        </button>
        <button className="viz-btn" type="button" onClick={() => setSeedText(random64().toString())}>
          Zufälliger Seed
        </button>
      </div>

      <div className="maps">
        <MapView title="Server A" seed={seed} placed={placedA} icons={icons} />
        <MapView title="Server B" seed={seed} placed={placedB} icons={icons} />
      </div>

      <table className="salttable">
        <caption>
          Struktur-Salt
          <small>Eine Zahl pro Strukturtyp. Zusammen mit dem Seed legt sie fest, wo die Struktur entsteht.</small>
        </caption>
        <thead>
          <tr>
            <th scope="col">Struktur</th>
            <th scope="col">Server A</th>
            <th scope="col">Server B</th>
          </tr>
        </thead>
        <tbody>
          {KINDS.map((k) => (
            <tr key={k.id}>
              <th scope="row">
                <img src={k.icon} alt="" width="24" height="24" className="pixel" />
                {k.name}
              </th>
              <td className="mono">{saltsA[k.id]}</td>
              <td className="mono">{saltsB[k.id]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="score" aria-live="polite">
        <strong>
          {same} von {placedA.length}
        </strong>
        <span>Strukturen stehen auf beiden Servern an derselben Stelle.</span>
      </div>
    </div>
  );
}

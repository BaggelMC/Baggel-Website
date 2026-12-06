import { useEffect, useRef, useState } from "react";
import { isVanillaLayout, mix, modU64, parseSeed, pillarLayout, reducedMotion, swapSpikes, useProgress, type Pillar } from "./lib";
import "./viz.css";

const SIDE = 256; // 256 × 256 = 65,536 cells, one per possible pillar layout
const TOTAL = SIDE * SIDE;
const BITS_START = 2 ** 48; // seeds a cracker has to consider
const BITS_END = 2 ** 32; // what is left after the pillars gave away 16 bits

type Phase = "idle" | "look" | "crack" | "narrow" | "done";

const fmt = (n: number) => Math.round(n).toLocaleString("de-DE");

function heightColor(h: number) {
  const t = (h - 76) / 27;
  return `hsl(${28 + t * 8} ${35 + t * 45}% ${36 + t * 34}%)`;
}

function Ring({ pillars, scanned, label, swapped }: { pillars: Pillar[]; scanned: number; label: string; swapped: number[] }) {
  return (
    <svg viewBox="-60 -60 120 120" role="img" aria-label={label} className="endring">
      <circle cx="0" cy="0" r="42" fill="none" stroke="var(--color-background-50)" strokeDasharray="1.5 2.5" />
      <circle cx="0" cy="0" r="3" fill="var(--color-background-100)" />
      {pillars.map((p, i) => {
        const r = p.radius * 1.25 + 1.5;
        const read = i < scanned;
        return (
          <g key={i} className={read ? "pillar pillar--read" : "pillar"}>
            {p.guarded && (
              <circle cx={p.x} cy={p.z} r={r + 2.2} fill="none" stroke="var(--color-text-50)" strokeDasharray="1.2 1.2" strokeWidth="0.6" />
            )}
            <circle cx={p.x} cy={p.z} r={r} fill={heightColor(p.height)} stroke="#0b0a09" strokeWidth="0.8" />
            {read && <circle cx={p.x} cy={p.z} r={r + 1.6} fill="none" stroke={swapped.includes(i) ? "var(--color-error)" : "var(--color-primary)"} strokeWidth="1.4" />}
            <text x={p.x} y={p.z + 1.5} textAnchor="middle" fontSize="4.2" fontFamily="var(--font-sans)" fontWeight="bold" fill="#0b0a09">
              {p.height}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** 65,536 cells. `p` is the share of seeds still in the running; every other cell has dissolved. */
function SeedField({ p, target, real, showReal }: { p: number; target: number; real: number; showReal: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const deaths = useRef<Float32Array | null>(null);
  if (!deaths.current) {
    const d = new Float32Array(TOTAL);
    for (let i = 0; i < TOTAL; i++) d[i] = mix(i, 17) / 4294967296;
    deaths.current = d;
  }

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(SIDE, SIDE);
    const px = new Uint32Array(img.data.buffer);
    const live = 0xff4f90d6; // ABGR of #d6904f
    const dead = [0x1e, 0x21, 0x25];
    const d = deaths.current!;
    for (let i = 0; i < TOTAL; i++) {
      let t = i === target ? 1 : Math.max(0, Math.min(1, (p - d[i]) / (0.2 * p + 1 / TOTAL)));
      if (i === target) {
        px[i] = 0xff98c7df; // #dfc798
      } else if (t >= 1) {
        px[i] = live;
      } else {
        const r = Math.round(dead[0] + (0xd6 - dead[0]) * t);
        const g = Math.round(dead[1] + (0x90 - dead[1]) * t);
        const b = Math.round(dead[2] + (0x4f - dead[2]) * t);
        px[i] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    }
    if (showReal && real !== target) px[real] = 0xff4444ef; // #ef4444
    ctx.putImageData(img, 0, 0);
  }, [p, target, real, showReal]);

  return <canvas ref={ref} width={SIDE} height={SIDE} className="seedfield" aria-hidden="true" />;
}

const cellPos = (i: number) => ({
  left: `${(((i % SIDE) + 0.5) / SIDE) * 100}%`,
  top: `${((Math.floor(i / SIDE) + 0.5) / SIDE) * 100}%`,
});

function Narrow({
  guarded,
  target,
  real,
  frozen,
}: {
  guarded: boolean;
  target: number;
  real: number;
  frozen: boolean;
}) {
  const p = useProgress(frozen || guarded ? 1e9 : 3600);
  const count = 2 ** (48 - 16 * p);
  const remaining = 2 ** (-16 * p); // share of the search space that is left
  return (
    <div className="narrow">
      <div className="fieldwrap">
        <SeedField p={remaining} target={target} real={real} showReal={false} />
        {p >= 1 && !guarded && <span className="marker" style={cellPos(target)} />}
      </div>
      <div className="counter">
        <span className="counter-num">{fmt(count)}</span>
        <span className="counter-unit">mögliche Seeds</span>
        <span className={`counter-div ${p >= 1 && !guarded ? "counter-div--on" : ""}`}>÷ 65.536</span>
      </div>
    </div>
  );
}

const NARRATION: Record<Phase, (g: boolean) => string> = {
  idle: () => "Die Hacker-Mod sucht den Seed. Ohne Hinweise muss sie 281 Billionen Möglichkeiten prüfen.",
  look: () => "Sie schaut sich die Säulen im End an.",
  crack: (g) =>
    g
      ? "Zwei Säulen haben ihre Höhen getauscht. Diese Anordnung kommt in Vanilla nicht vor."
      : "Die Anordnung verrät die unteren 16 Bit des Seeds.",
  narrow: (g) => (g ? "Die Mod findet zu dieser Anordnung keinen passenden Seed." : "Von 65.536 Gruppen bleibt nur eine übrig."),
  done: (g) =>
    g
      ? "Kein Treffer. Die Mod muss weiter alle 281 Billionen Seeds prüfen."
      : "Aus 281 Billionen werden 4,29 Milliarden Seeds, 65.536-mal weniger Arbeit.",
};

export default function EndPillars() {
  const [seedText, setSeedText] = useState("4617284905");
  const [guarded, setGuarded] = useState(false);
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [scanned, setScanned] = useState(0);
  const [swapM, setSwapM] = useState(0);

  const seed = parseSeed(seedText);
  const realKey = Number(modU64(seed) % BigInt(TOTAL));
  const shownKey = realKey;
  const base = pillarLayout(realKey);
  const pillars = guarded ? swapSpikes(base, swapM) : base;
  const swapped = guarded
    ? pillars.map((p, i) => (p.height !== base[i].height ? i : -1)).filter((i) => i >= 0)
    : [];

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRun(0);
    setPhase("idle");
    setScanned(0);
  }, [seedText, guarded]);

  useEffect(() => {
    if (run === 0) return;
    let dead = false;
    const slow = reducedMotion() ? 0.25 : 1;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms * slow));
    (async () => {
      // SeedGuard swaps a random pair. Show a typical case: one that matches no vanilla layout.
      const options = Array.from({ length: 10 }, (_, m) => m).filter((m) => !isVanillaLayout(swapSpikes(pillarLayout(realKey), m)));
      setSwapM(options.length ? options[Math.floor(Math.random() * options.length)] : 0);
      setScanned(0);
      setPhase("look");
      for (let i = 1; i <= 10; i++) {
        await sleep(380);
        if (dead) return;
        setScanned(i);
      }
      await sleep(600);
      if (dead) return;
      setPhase("crack");
      await sleep(2200);
      if (dead) return;
      setPhase("narrow");
      await sleep(guarded ? 1800 : 4300);
      if (dead) return;
      setPhase("done");
    })();
    return () => {
      dead = true;
    };
  }, [run]);

  const running = run > 0 && phase !== "done";
  const bitsLit = phase === "idle" ? 0 : phase === "look" ? Math.round(scanned * 1.6) : 16;
  const keyBits = shownKey.toString(2).padStart(16, "0");
  const failed = guarded && (phase === "crack" || phase === "narrow" || phase === "done");

  return (
    <div className="viz pillarviz">
      <form
        className="viz-controls"
        onSubmit={(e) => {
          e.preventDefault();
          if (!running) setRun((r) => r + 1);
        }}
      >
        <label className="viz-field">
          <span>Seed</span>
          <input type="text" value={seedText} onChange={(e) => setSeedText(e.target.value)} spellCheck={false} aria-label="Seed" />
        </label>
        <div className="viz-field">
          <span>Server</span>
          <div className="viz-tabs" role="group" aria-label="SeedGuard">
            <button type="button" aria-pressed={!guarded} onClick={() => setGuarded(false)}>
              Vanilla
            </button>
            <button type="button" aria-pressed={guarded} onClick={() => setGuarded(true)}>
              SeedGuard
            </button>
          </div>
        </div>
        <button className="viz-btn viz-btn--solid" type="submit" disabled={running}>
          {phase === "done" ? "Nochmal" : "Starten"}
        </button>
      </form>

      <p className="narration" aria-live="polite">
        {NARRATION[phase](guarded)}
      </p>

      <div className="pillarscene">
        <section className="node">
          <h4>Das End</h4>
          <div className="node-body node-body--end">
            <Ring pillars={pillars} scanned={scanned} swapped={phase === "idle" || phase === "look" ? [] : swapped} label="Die zehn Obsidiansäulen im End" />
          </div>
        </section>

        <section className="node">
          <h4>Hacker-Mod</h4>
          <div className="node-body node-body--mod">
            <div className="bitrow" aria-label="gelesene Bits">
              {Array.from({ length: 16 }, (_, i) => (
                <i key={i} className={failed ? "fail" : i < bitsLit ? "on" : ""}>
                  {failed ? "?" : i < bitsLit ? keyBits[i] : ""}
                </i>
              ))}
            </div>
            <div className="bitcap">{failed ? "0 von 16 Bit bekannt" : `${bitsLit} von 16 Bit bekannt`}</div>
            <Narrow
              key={run}
              guarded={guarded}
              target={shownKey}
              real={realKey}
              frozen={phase !== "narrow" && phase !== "done"}
            />
          </div>
        </section>
      </div>

      <div className="fieldlegend">
        {phase === "done" && !guarded && (
          <span>
            <i className="dot dot--found" /> Hier liegt der Seed, und hier sucht die Mod
          </span>
        )}
        {phase === "done" && guarded && (
          <span>
            <i className="dot dot--real" /> Hier haben zwei Säulen die Höhe getauscht
          </span>
        )}
        {phase !== "done" && (
          <span className="muted">
            Jedes Feld im Raster steht für 4,29 Milliarden Seeds, zusammen sind es 65.536 Felder.
          </span>
        )}
      </div>
    </div>
  );
}

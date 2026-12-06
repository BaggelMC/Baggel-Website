import { useEffect, useRef, useState } from "react";
import { hashSeed, mix, parseSeed, random64, reducedMotion, useProgress } from "./lib";
import "./viz.css";

type Phase = "idle" | "seed" | "hash" | "cut" | "random" | "send" | "mod";

interface Attempt {
  guess: string;
  hash: string; // first 64 bits of the guess's hash, hex
}

interface Run {
  guarded: boolean;
  seed: string;
  digest: string; // full SHA-256, hex
  sent: string; // what the client receives, 16 hex chars
  attempts: Attempt[];
}

const HEX = "0123456789abcdef";
function randomHex64() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hex text that settles from left to right, scrambled characters flicker until then. */
function Scramble({ text, duration, mark = 0, visible = text.length }: { text: string; duration: number; mark?: number; visible?: number }) {
  const p = useProgress(duration);
  const frame = Math.floor((p * duration) / 55);
  const settled = Math.floor(p * text.length * 1.02);
  return (
    <code className="scramble" aria-label={text}>
      {Array.from(text, (c, i) => {
        const done = i < settled;
        const ch = done ? c : HEX[mix(i, frame) & 15];
        return (
          <span key={i} className={`${done ? "" : "flicker"} ${i < mark ? "keep" : ""} ${i >= visible ? "gone" : ""}`}>
            {ch}
          </span>
        );
      })}
    </code>
  );
}

/** The hash loses characters from the end, in place, until 64 bits remain. */
function CutOff({ text, duration, onCount }: { text: string; duration: number; onCount: (bits: number) => void }) {
  const p = useProgress(duration);
  const eased = p * p * (3 - 2 * p);
  const remaining = 64 - Math.floor(eased * 48);
  useEffect(() => onCount(remaining * 4), [remaining]);
  return <Scramble text={text} duration={0} mark={16} visible={remaining} />;
}

/** Slot machine: every digit spins and locks in one after another. */
function Slots({ value, duration }: { value: string; duration: number }) {
  const p = useProgress(duration);
  const frame = Math.floor((p * duration) / 60);
  return (
    <div className="slots" aria-label={value}>
      {Array.from(value, (c, i) => {
        const lockAt = 0.2 + 0.78 * (i / value.length);
        const done = p >= lockAt;
        return (
          <span key={i} className={`reel ${done ? "reel--done" : "reel--spin"}`}>
            {done ? c : HEX[mix(i, frame, 3) & 15]}
          </span>
        );
      })}
    </div>
  );
}

/** One guess by the hacker mod: hash it, compare it with the number it received. */
function AttemptRow({ attempt, received }: { attempt: Attempt; received: string }) {
  const hit = attempt.hash === received;
  const p = useProgress(900);
  return (
    <li className={`attempt ${p >= 1 ? (hit ? "attempt--hit" : "attempt--miss") : ""}`}>
      <span className="attempt-guess">Tipp {attempt.guess}</span>
      <Scramble text={attempt.hash} duration={900} />
      <span className="attempt-result" aria-live="polite">
        {p >= 1 ? (hit ? "= passt, Seed bestätigt" : "≠ falsch") : "…"}
      </span>
    </li>
  );
}

const NARRATION: Record<Phase, (g: boolean) => string> = {
  idle: () => "Gib einen Seed ein und schick ihn los.",
  seed: () => "Der Server kennt deinen echten Seed.",
  hash: () => "Minecraft verwürfelt ihn mit SHA-256.",
  cut: () => "Davon behält es nur die ersten 64 Bit.",
  random: () => "SeedGuard würfelt stattdessen eine Zufallszahl. Der echte Seed bleibt auf dem Server.",
  send: () => "Die Zahl geht an den Client.",
  mod: (g) =>
    g
      ? "Die Hacker-Mod rät, aber kein Tipp passt je zur Zufallszahl."
      : "Die Hacker-Mod rät den richtigen Seed, hasht ihn und vergleicht. Die Zahl passt: Seed bestätigt.",
};

export default function SeedHashPipeline() {
  const [seedText, setSeedText] = useState("4617284905");
  const [guarded, setGuarded] = useState(false);
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [data, setData] = useState<Run | null>(null);
  const [shown, setShown] = useState(0);
  const [finished, setFinished] = useState(false);
  const [bits, setBits] = useState(256);

  // Editing the seed or flipping the switch starts over.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRun(0);
    setPhase("idle");
    setData(null);
    setFinished(false);
  }, [seedText, guarded]);

  useEffect(() => {
    if (run === 0) return;
    let dead = false;
    const slow = reducedMotion() ? 0.25 : 1;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms * slow));
    const alive = () => !dead;

    (async () => {
      const seed = parseSeed(seedText);
      const real = await hashSeed(seed);
      const guessSeeds = [seed, ...Array.from({ length: guarded ? 3 : 0 }, () => BigInt.asUintN(63, random64()) % 10000000000n)];
      const attempts: Attempt[] = [];
      for (const g of guessSeeds) {
        const h = await hashSeed(g);
        attempts.push({ guess: g.toString(), hash: h.digest.slice(0, 16) });
      }
      if (!alive()) return;
      setData({
        guarded,
        seed: seed.toString(),
        digest: real.digest,
        sent: guarded ? randomHex64() : real.digest.slice(0, 16),
        attempts,
      });
      setShown(0);
      setFinished(false);

      setPhase("seed");
      await sleep(1600);
      if (!alive()) return;
      if (guarded) {
        setPhase("random");
        await sleep(3400);
      } else {
        setPhase("hash");
        await sleep(3300);
        if (!alive()) return;
        setPhase("cut");
        await sleep(3000);
      }
      if (!alive()) return;
      setPhase("send");
      await sleep(1700);
      if (!alive()) return;
      setPhase("mod");
      for (let i = 1; i <= attempts.length; i++) {
        setShown(i);
        await sleep(1500);
        if (!alive()) return;
      }
      setFinished(true);
    })();

    return () => {
      dead = true;
    };
  }, [run]);

  const running = run > 0 && !finished;
  const sentVisible = phase === "send" || phase === "mod";
  const g = data?.guarded ?? guarded;

  return (
    <div className="viz hashviz">
      <form
        className="viz-controls"
        onSubmit={(e) => {
          e.preventDefault();
          if (!running) setRun((r) => r + 1);
        }}
      >
        <label className="viz-field">
          <span>Seed</span>
          <input
            type="text"
            value={seedText}
            onChange={(e) => setSeedText(e.target.value)}
            spellCheck={false}
            aria-label="Seed"
          />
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
          {finished ? "Nochmal" : "Senden"}
        </button>
      </form>

      <p className="narration" aria-live="polite">
        {NARRATION[phase](g)}
      </p>

      <div className="scene">
        <section className={`node node--server ${phase === "random" ? "node--guard" : ""}`}>
          <h4>Server</h4>
          <div className="node-body node-body--server">
            <div className="slot">
              <span className="slot-label">Seed</span>
              <div className={`seedrow ${phase === "seed" ? "seedrow--hot" : ""} ${phase === "idle" ? "seedrow--idle" : ""}`}>
                {data?.seed ?? seedText}
              </div>
            </div>

            <div
              className={`link ${phase === "hash" || phase === "cut" ? "link--flow" : ""} ${g ? "link--cut" : ""} ${
                phase === "idle" || phase === "seed" ? "link--wait" : ""
              }`}
              aria-hidden="true"
            >
              <span className="link-line" />
              <span className="link-label">{g ? "keine Verbindung" : "SHA-256"}</span>
            </div>

            <div className="slot">
              <span className="slot-label">{g ? "Zufallszahl" : "Hash"}</span>
              <div className="outrow">
                {(phase === "idle" || phase === "seed") && <span className="muted">…</span>}
                {phase === "hash" && data && <Scramble text={data.digest} duration={2400} mark={16} />}
                {phase === "cut" && data && <CutOff text={data.digest} duration={2200} onCount={setBits} />}
                {phase === "random" && data && <Slots value={data.sent} duration={2600} />}
                {sentVisible && data && !g && <Scramble text={data.digest} duration={0} mark={16} visible={16} />}
                {sentVisible && data && g && <Slots value={data.sent} duration={0} />}
              </div>
              <div className="bitline">
                {phase === "hash" && "256 Bit"}
                {phase === "cut" && `${bits} Bit`}
                {phase === "random" && "64 Bit"}
                {sentVisible && "64 Bit, gesendet"}
              </div>
            </div>
          </div>
        </section>

        <div className="wire" aria-hidden="true">
          {phase === "send" && data && <span className="packet-fly">{data.sent}</span>}
        </div>

        <section className={`node node--client ${g ? "node--tall" : ""}`}>
          <h4>Client mit Hacker-Mod</h4>
          <div className="node-body">
            {!sentVisible && <span className="muted">wartet</span>}
            {phase === "send" && <span className="muted">empfängt…</span>}
            {phase === "mod" && data && (
              <>
                <div className="tiny">
                  Empfangen: <code>{data.sent}</code>
                </div>
                <ul className="attempts">
                  {data.attempts.slice(0, shown).map((a, i) => (
                    <AttemptRow key={`${run}-${i}`} attempt={a} received={data.sent} />
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

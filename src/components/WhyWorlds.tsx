import { useState } from "react";
import type { CSSProperties } from "react";
import type { Leg } from "../lib/coupons";
import type { BetBuild, BetWorld } from "../lib/iddaaCompare";
import { STAT_UNIT } from "../lib/iddaaCompare";
import { answerOf } from "../lib/kuponWhy";
import { WhyAnswer } from "./KuponWhy";
import { PlayerHead } from "./PlayerHead";
import { WhyBuild } from "./WhyBuild";
import "./KuponWhy.css";

// PROTOTYPE (two worlds, Can 2026-11-28): a teammate who may sit. The Why tab opens on our weighed
// number; each world is a tile that turns the whole tab into "he plays" or "he sits".

const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/** The normal distribution's share below z. */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export type World = "ours" | "plays" | "sits";

/** The leg as it stands in one world: our number, its chance and its build there. */
export function legIn(leg: Leg, world: World): Leg {
  const b = leg.line.build;
  const w = b?.worlds?.[0];
  const a = answerOf(leg);
  if (world === "ours" || !b || !w || b.plays == null || !a) return leg;
  const line = world === "plays" ? b.plays : w.line;
  const doubt = b.reasons.find((r) => r.kind === "teammate_doubt");
  const full = w.line - b.plays;
  const dm = doubt ? doubt.minutes / Math.max(w.sits, 0.01) : 0;
  const reasons = b.reasons
    .map((r) =>
      r.kind !== "teammate_doubt"
        ? r
        : {
            ...r,
            kind: "teammates_out",
            text: `${last(w.name)} out`,
            change: full,
            minutes: dm,
          },
    )
    .filter(
      (r) =>
        world === "sits" ||
        r.kind !== "teammates_out" ||
        r.text !== `${last(w.name)} out`,
    );
  const minutes =
    b.minutes != null && doubt
      ? b.minutes - doubt.minutes + (world === "sits" ? dm : 0)
      : b.minutes;
  const build: BetBuild = { ...b, line, reasons, minutes };
  return {
    ...leg,
    chance: phi((line - leg.at) / a.sd),
    line: { ...leg.line, ours: line, build },
  };
}

const last = (name: string) => name.split(" ").slice(-1)[0];

/** A pen strike, drawn by hand across a face: he sits. */
export function PenStrike({
  size = 30,
  half = false,
}: {
  size?: number;
  half?: boolean;
}) {
  return (
    <svg
      className={`ic-kw-pen strike${half ? " half" : ""}`}
      width={size}
      height={size}
      viewBox="0 0 30 30"
      aria-hidden="true"
    >
      <path
        d={
          half
            ? "M3.5 23.5C7 20.6 10.5 17.8 14.4 14.6"
            : "M3.5 23.5C9 19 13.5 15.5 18 11.5 21 9 24 6.6 27 4.8"
        }
        pathLength={1}
      />
    </svg>
  );
}

/** A pen ring, drawn by hand around a face: this is what happened. */
export function PenRing({ size = 38 }: { size?: number }) {
  return (
    <svg
      className="ic-kw-pen ring"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path
        d="M14.6 3.9C11.7 2.4 5.6 3 3.7 7.6 2 11.9 5.1 16.4 10.2 16.4 15 16.4 17.6 12.7 16.6 8.7 16.1 6.6 14.3 5 12 4.5"
        transform="rotate(38 10 10.2)"
        pathLength={1}
      />
    </svg>
  );
}

/** His face with his chance drawn around it as an arc. */
export function ChanceFace({
  w,
  share,
  struck,
  half,
  bare,
  size = 30,
}: {
  w: BetWorld;
  share: number;
  struck?: boolean;
  half?: boolean;
  bare?: boolean;
  size?: number;
}) {
  const r = size / 2 + 3;
  const c = 2 * Math.PI * r;
  return (
    <span className="ic-kw-cf" style={{ "--s": `${size}px` } as CSSProperties}>
      {!bare && (
        <svg
          className="arc"
          width={size + 10}
          height={size + 10}
          viewBox={`0 0 ${size + 10} ${size + 10}`}
          aria-hidden="true"
        >
          <circle className="t" cx={r + 2} cy={r + 2} r={r} />
          <circle
            className="f"
            cx={r + 2}
            cy={r + 2}
            r={r}
            strokeDasharray={`${c * share} ${c}`}
            transform={`rotate(-90 ${r + 2} ${r + 2})`}
          />
        </svg>
      )}
      <PlayerHead player={{ id: w.player_id, name: w.name }} size={size} />
      {struck && <PenStrike size={size < 20 ? size + 2 : size + 6} />}
      {half && <PenStrike size={size + 6} half />}
    </span>
  );
}

/** The Why tab of a bet with a teammate who may sit. */
export function WhyPanel({ leg }: { leg: Leg }) {
  const b = leg.line.build;
  const w = b?.worlds?.[0];
  const settled = w?.played != null;
  const happened: World = w?.played === true ? "plays" : "sits";
  const [picked, setPicked] = useState<World>("ours");
  if (!b || !w || b.plays == null) {
    return (
      <>
        <WhyAnswer leg={leg} />
        <WhyBuild leg={leg} />
      </>
    );
  }
  const world: World = settled && picked === "ours" ? happened : picked;
  const shown = legIn(leg, world);
  const unit = STAT_UNIT[leg.stat];
  const tiles: { id: World; share: number | null }[] = [
    { id: "plays", share: 1 - w.sits },
    { id: "ours", share: null },
    { id: "sits", share: w.sits },
  ];
  return (
    <>
      <div
        className={`ic-kw-worlds${settled ? " is-settled" : ""}`}
        role="radiogroup"
        aria-label="Lineup worlds"
      >
        {tiles.map((t) => {
          const l = legIn(leg, t.id);
          const on = world === t.id;
          const dead = settled && t.id !== "ours" && t.id !== happened;
          const live = settled && t.id === happened;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`ic-kw-world${on ? " is-on" : ""}${dead ? " is-dead" : ""}${live ? " is-live" : ""}`}
              onClick={() => setPicked(t.id)}
            >
              <span className="who">
                {t.id === "ours" ? (
                  <svg
                    className="mix"
                    width="40"
                    height="40"
                    viewBox="0 0 40 40"
                    aria-hidden="true"
                  >
                    <line x1="5" x2="35" y1="20" y2="20" />
                    <circle className="g" cx="5" cy="20" r="3.4" />
                    <circle className="g" cx="35" cy="20" r="3.4" />
                    <circle className="o" cx={5 + 30 * w.sits} cy="20" r="5" />
                  </svg>
                ) : (
                  <>
                    <ChanceFace
                      w={w}
                      share={settled ? 0 : (t.share ?? 0)}
                      struck={t.id === "sits"}
                      bare={settled}
                    />
                    {live && t.id === "plays" && <PenRing size={50} />}
                  </>
                )}
                <span className="lbl">
                  {t.id === "ours" ? (
                    "Ours"
                  ) : (
                    <>
                      {last(w.name)}{" "}
                      {t.id === "plays"
                        ? settled
                          ? "played"
                          : "plays"
                        : settled
                          ? "sat"
                          : "sits"}
                    </>
                  )}
                </span>
                {t.id !== "ours" && !settled && (
                  <b className="pc num">{Math.round((t.share ?? 0) * 100)}%</b>
                )}
              </span>
              <span className="n">
                <b className="num">{f1(l.line.ours ?? 0)}</b>
                <span className="sr-only"> {unit}</span>
              </span>
              <span className="ch">
                <i aria-hidden="true">
                  <i
                    style={
                      {
                        "--w": `${Math.round(l.chance * 100)}%`,
                      } as CSSProperties
                    }
                  />
                </i>
                <b className="num">{Math.round(l.chance * 100)}%</b>
              </span>
            </button>
          );
        })}
      </div>
      <WhyAnswer
        leg={shown}
        ghosts={world === "ours" ? [b.plays, w.line] : [leg.line.ours ?? 0]}
        beam={[b.plays, w.line]}
        got={settled ? leg.line.actual : null}
        tag={world === "ours" ? "Ours" : world === "plays" ? "Plays" : "Sits"}
      />
      <WhyBuild leg={shown} doubt={world === "ours" ? w : null} />
    </>
  );
}

/** On a settled slip row: which world happened, with his face (struck when he sat). */
export function WorldLine({ leg }: { leg: Leg }) {
  const w = leg.line.build?.worlds?.[0];
  if (!w || w.played == null) return null;
  return (
    <span className="ic-kw-cue">
      <ChanceFace w={w} share={0} size={16} bare struck={!w.played} />
      {last(w.name)} {w.played ? "played" : "sat"}
    </span>
  );
}

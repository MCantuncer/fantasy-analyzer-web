import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "@phosphor-icons/react";
import { fetchSeeds } from "../api/client";
import { upgradeRequired } from "../lib/plans";
import { useFeature } from "../lib/pro";
import {
  GAP_SCALE,
  dayIndex,
  dayLabel,
  evidence,
  groupsOf,
  inUnit,
  labelAt,
  needFromHere,
  nextVerdict,
  nightsPlanned,
  nightsSettled,
  pathOf,
  pct,
  rootsOf,
  seedsOf,
  signed,
  stepLabel,
  totals,
  type Root,
  type Seed,
  type SeedFact,
  type SeedNight,
  type SeedPath,
} from "../lib/seeds";
import { ProInside } from "./ProInside";
import { Waiting } from "./Waiting";
import "./Seeds.css";

/** The seed open in the sheet lives in the URL, so Back closes it and a link opens it. */
export const SEED_PARAM = "seed";
const PHONE = "(max-width: 820px)";
/** What the board shows: nights behind tonight and ahead of it. */
const WIDE = { d0: -11, d1: 14 };
const NARROW = { d0: -7, d1: 14 };

function usePhone() {
  const [phone, setPhone] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.(PHONE).matches,
  );
  useEffect(() => {
    const m = window.matchMedia?.(PHONE);
    if (!m) return;
    const on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

/** Width and height of an element, following it as it resizes (0 until measured). */
function useSize<T extends HTMLElement>(): [
  React.RefObject<T | null>,
  number,
  number,
] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize([el.clientWidth, el.clientHeight]);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, size[0], size[1]];
}

const readSeed = () =>
  new URLSearchParams(window.location.search).get(SEED_PARAM);

/** Marks the history entry a seed's sheet was opened into, so closing it can step back off it. */
const SHEET_KEY = "seedSheet";

const onSheetEntry = () => {
  const st = window.history.state as Record<string, unknown> | null;
  return !!st && typeof st === "object" && st[SHEET_KEY] === true;
};

function seedUrl(id: string | null) {
  const q = new URLSearchParams(window.location.search);
  if (id) q.set(SEED_PARAM, id);
  else q.delete(SEED_PARAM);
  return `${window.location.pathname}?${q}`;
}

/**
 * Opening a seed adds one history entry (so the browser's Back closes it); closing it steps back off
 * that entry instead of adding another, so the page's door ("← Our Estimates", which is Back) never
 * lands on a sheet that was already closed.
 */
function openSeed(id: string) {
  const st = (window.history.state as Record<string, unknown> | null) ?? {};
  if (onSheetEntry()) window.history.replaceState(st, "", seedUrl(id));
  else window.history.pushState({ ...st, [SHEET_KEY]: true }, "", seedUrl(id));
}

/** True when closing went back a step (the popstate closes the sheet). */
function closeSeed(): boolean {
  if (onSheetEntry()) {
    window.history.back();
    return true;
  }
  window.history.replaceState(window.history.state, "", seedUrl(null));
  return false;
}

/** Seeds: every engine idea on trial, one row each, on one calendar with tonight's gold line. */
export function Seeds({ onBack }: { onBack: () => void }) {
  const allowed = useFeature("estimates");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["seeds"],
    queryFn: () => fetchSeeds(),
    enabled: allowed,
    staleTime: 5 * 60_000,
    retry: (n, err) => !upgradeRequired(err) && n < 3,
  });
  const ended = !!upgradeRequired(q.error);
  useEffect(() => {
    if (ended) qc.invalidateQueries({ queryKey: ["me"] });
  }, [ended, qc]);
  const [open, setOpen] = useState<string | null>(readSeed);
  useEffect(() => {
    const onPop = () => setOpen(readSeed());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const data = q.data;
  const seeds = useMemo(() => (data ? seedsOf(data) : null), [data]);
  if (!allowed || ended) return <ProInside ended={ended} onBack={onBack} />;
  const today = data && seeds ? (data.today ?? lastNight(seeds)) : null;
  return (
    <div className="sd">
      <h1 className="page-title" data-wait-lamp="">
        Seeds
      </h1>
      {q.isPending && <Waiting label="Loading the seeds" className="wt-solo" />}
      {q.error && !ended && (
        <section className="card error stack" role="alert">
          <p>
            {q.error instanceof Error
              ? q.error.message
              : "Couldn’t load the seeds."}
          </p>
        </section>
      )}
      {seeds && today && (
        <Board
          seeds={order(seeds)}
          today={today}
          open={open}
          onOpen={(id) => {
            openSeed(id);
            setOpen(id);
          }}
          onClose={() => {
            closeSeed();
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

function lastNight(seeds: Seed[]): string | null {
  const all = seeds.flatMap((s) => s.nights.map((q) => q.date)).sort();
  return all[all.length - 1] ?? null;
}

/** On trial first, soonest verdict first and open ones last; then sprouted, then dropped. */
function order(seeds: Seed[]): Seed[] {
  const rank = { trial: 0, sprouted: 1, dropped: 2 } as const;
  return [...seeds].sort(
    (a, b) =>
      rank[a.state] - rank[b.state] ||
      (a.state === "trial"
        ? (a.verdict ?? "9999").localeCompare(b.verdict ?? "9999")
        : 0),
  );
}

interface Shown {
  seed: Seed;
  roots: Root[];
  /** the one sprouted seed that carries the pen's ring (never two of a kind on a page) */
  ringed: boolean;
  /** the latest dropped seed, which carries the pen's one correction */
  penned: boolean;
  /** a dropped idea's path over the seasons it was tested on */
  path: SeedPath | null;
}

function Board({
  seeds,
  today,
  open,
  onOpen,
  onClose,
}: {
  seeds: Seed[];
  today: string;
  open: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const phone = usePhone();
  const win = phone ? NARROW : WIDE;
  const shown: Shown[] = useMemo(() => {
    const firstSprout = seeds.find((s) => s.state === "sprouted")?.id;
    const lastDrop = seeds
      .filter((s) => s.state === "dropped")
      .sort((a, b) =>
        (b.state_date ?? "").localeCompare(a.state_date ?? ""),
      )[0]?.id;
    return seeds.map((seed) => ({
      seed,
      roots: rootsOf(seed, today),
      ringed: seed.id === firstSprout,
      penned: seed.id === lastDrop,
      path: seed.state === "dropped" ? pathOf(seed) : null,
    }));
  }, [seeds, today]);
  const onTrial = seeds.filter((s) => s.state === "trial").length;
  const next = nextVerdict(seeds);
  const opened = shown.find((s) => s.seed.id === open) ?? null;
  const rows = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const [lane, setLane] = useState<{ left: number; width: number } | null>(
    null,
  );
  const [rested, setRested] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setRested(true), 1700);
    return () => window.clearTimeout(t);
  }, []);
  const close = () => {
    const back = open ? rows.current.get(open) : null;
    onClose();
    back?.focus({ preventScroll: true });
  };
  const nowX = lane
    ? lane.left + geom(lane.width, 10, win.d0, win.d1).x(0)
    : null;
  // tonight's line runs through the seeds that live on the calendar, and stops above the dropped paths
  const board = useRef<HTMLElement>(null);
  const firstPath = shown.find((s) => s.path)?.seed.id;
  const [nowEnd, setNowEnd] = useState<number | null>(null);
  useLayoutEffect(() => {
    const row = firstPath ? rows.current.get(firstPath)?.closest("li") : null;
    const top =
      row && board.current
        ? row.getBoundingClientRect().top -
          board.current.getBoundingClientRect().top
        : null;
    setNowEnd((was) => (was === top ? was : top));
  }, [firstPath, lane, phone]);
  return (
    <>
      <p className="sd-tally">
        <span>
          <span className="sd-g sd-g-said" aria-hidden="true" />
          <b>{onTrial}</b> on trial
        </span>
        {next && (
          <span>
            Next verdict <b>{dayLabel(next)}</b>
          </span>
        )}
        <span>
          <span className="sd-g sd-g-good" aria-hidden="true" />
          <b>{seeds.filter((s) => s.state === "sprouted").length}</b> sprouted
        </span>
        <span>
          <span className="sd-g sd-g-bad" aria-hidden="true" />
          <b>{seeds.filter((s) => s.state === "dropped").length}</b> dropped
        </span>
      </p>
      <section
        ref={board}
        className={`sd-board${rested ? " is-rested" : ""}${opened ? " is-behind" : ""}`}
        aria-label={`Seeds, night of ${dayLabel(today)}`}
        inert={opened ? true : undefined}
      >
        <div className="sd-grid">
          <Calendar win={win} today={today} />
        </div>
        <ol className="sd-rows">
          {shown.map((s, i) => (
            <li
              key={s.seed.id}
              className={
                s.seed.state !== "trial" && shown[i - 1]?.seed.state === "trial"
                  ? "is-done-first"
                  : ""
              }
            >
              <a
                ref={(el) => {
                  if (el) rows.current.set(s.seed.id, el);
                  else rows.current.delete(s.seed.id);
                }}
                className={`sd-seed is-${s.seed.state}`}
                href={`?view=seeds&${SEED_PARAM}=${s.seed.id}`}
                style={{ ["--d" as string]: `${120 + i * 50}ms` }}
                aria-label={spoken(s)}
                onClick={(e) => {
                  e.preventDefault();
                  onOpen(s.seed.id);
                }}
              >
                <div className="sd-who">
                  <h2 className="sd-name">{s.seed.name}</h2>
                  <p className="sd-chg">{s.seed.change}</p>
                  <StateLine seed={s.seed} />
                </div>
                <Lane
                  shown={s}
                  today={today}
                  win={win}
                  path={s.path}
                  ruler={i === 0}
                  onPlace={
                    i === 0 && !phone
                      ? (el, width) => {
                          const board = el.closest(".sd-board");
                          if (!board) return;
                          const l =
                            el.getBoundingClientRect().left -
                            board.getBoundingClientRect().left;
                          setLane((was) =>
                            was && was.left === l && was.width === width
                              ? was
                              : { left: l, width },
                          );
                        }
                      : undefined
                  }
                />
                <div className="sd-figs">
                  <Figures shown={s} />
                  <p className="sd-ev">
                    <Evidence seed={s.seed} roots={s.roots} />
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ol>
        {!phone && nowX != null && (
          <div
            className="sd-nowline"
            style={{
              left: nowX - 0.5,
              ...(nowEnd != null
                ? { bottom: "auto", height: Math.max(0, nowEnd - 30 - 6) }
                : {}),
            }}
            aria-hidden="true"
          />
        )}
      </section>
      {opened && <Sheet shown={opened} today={today} onClose={close} />}
    </>
  );
}

function StateLine({ seed }: { seed: Seed }) {
  if (seed.state === "trial" || !seed.state_date) return null;
  const good = seed.state === "sprouted";
  return (
    <p className="sd-state">
      <span
        className={`sd-g ${good ? "sd-g-good" : "sd-g-bad"}`}
        aria-hidden="true"
      />
      {good ? "Sprouted" : "Dropped"} {dayLabel(seed.state_date)}
    </p>
  );
}

/**
 * The early stop under the bar (api app/seeds.py): a seed on trial is dropped before its date once a
 * record as low as its own would be 1-in-100 bad luck had it met its bar. Shows how far it is from that.
 */
function StopLine({ seed }: { seed: Seed }) {
  if (!seed.stop) return null;
  const early = seed.state === "dropped";
  return (
    <p className={`sd-barline sd-stopline${early ? " is-stopped" : ""}`}>
      <span className="sd-k">
        <span className="sd-g sd-g-bad" aria-hidden="true" />
        Stop
      </span>
      <span>
        {early ? (
          <>
            Dropped early: a record this low is{" "}
            <b>{luckOf(seed.stop_chance)}</b> bad luck at its bar
          </>
        ) : (
          <>
            Early once its record would be 1-in-100 bad luck · now{" "}
            <b>{luckOf(seed.stop_chance)}</b>
          </>
        )}
      </span>
    </p>
  );
}

/** "1 in 37" for a chance; "on its bar" once the record is at its bar or above. */
function luckOf(chance: number | null | undefined): string {
  if (chance == null) return "–";
  if (chance >= 0.5) return "on its bar";
  return `1 in ${Math.round(1 / chance).toLocaleString("en-US")}`;
}

/* ---------------- figures ---------------- */

function Key({ label, hollow }: { label: string; hollow?: boolean }) {
  return (
    <span className="sd-k">
      <span
        className={`sd-g ${hollow ? "sd-g-said" : "sd-g-hap"}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function Count({ w, n }: { w: number; n: number }) {
  return (
    <>
      {w} <small>of</small> {n}
    </>
  );
}

/** The pair beside a row: ○ what was said (or needed), ● what happened, in the chart's own marks. */
function Figures({ shown }: { shown: Shown }) {
  const { seed } = shown;
  if (seed.kind === "groups") {
    return (
      <div className="sd-two">
        {groupsOf(seed).map((g) => {
          const t = totals(seed.nights.filter((q) => q.group === g));
          return (
            <GroupRow
              key={g}
              label={g}
              said={t.n ? pct(t.said) : "–"}
              won={t.n ? pct(t.w / t.n) : "–"}
            />
          );
        })}
        <span />
        <Key label={seed.said_label} hollow />
        <Key label={seed.happened_label} />
      </div>
    );
  }
  let said: ReactNode = "–";
  let hap: ReactNode = "–";
  if (seed.kind === "ghost") {
    const f = seed.facts[0];
    if (f) {
      said = factValue(f, "said");
      hap = factValue(f, "happened");
    }
  } else if (seed.kind === "pair") {
    const t = totals(seed.nights);
    if (t.n) {
      said = <Count w={t.aw} n={t.an} />;
      hap = <Count w={t.w} n={t.n} />;
    }
  } else {
    const r = shown.roots[0];
    if (r) {
      said = pct(r.tip.p);
      hap =
        r.tip.n <= 12 ? (
          <Count w={r.tip.w} n={r.tip.n} />
        ) : (
          pct(r.tip.w / r.tip.n)
        );
    }
  }
  return (
    <div className="sd-pair">
      <span className="sd-fig is-said">
        <span className="sd-v">{said}</span>
        <Key label={seed.said_label} hollow />
      </span>
      <span className="sd-fig">
        <span className="sd-v">{hap}</span>
        <Key label={seed.happened_label} />
      </span>
    </div>
  );
}

type Fact = SeedFact;

/** A fact's number in its own unit: a share, seasons as "5 of 8", or a stat's signed miss. */
function factValue(f: Fact, side: "said" | "happened"): ReactNode {
  const v = f[side];
  const unit = f.unit ?? "%";
  if (unit === "%") return pct(v);
  if (unit === "seasons") return <Count w={Math.round(v * f.n)} n={f.n} />;
  const words: Record<string, string> = {
    ast: "ast",
    "3pm": "3PM",
    pts: "pts",
  };
  const num =
    side === "said"
      ? v === 0
        ? "above 0"
        : Math.abs(v).toFixed(1)
      : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
  return (
    <>
      {num} <small>{words[unit] ?? unit}</small>
    </>
  );
}

function GroupRow({
  label,
  said,
  won,
}: {
  label: string;
  said: string;
  won: string;
}) {
  return (
    <>
      <span className="sd-rl">{label}</span>
      <span className="sd-v is-said">{said}</span>
      <span className="sd-v">{won}</span>
    </>
  );
}

function Evidence({ seed, roots }: { seed: Seed; roots: Root[] }) {
  const settled = nightsSettled(seed);
  const planned = nightsPlanned(seed);
  let count: number;
  if (seed.kind === "ghost") count = seed.facts[0]?.n ?? 0;
  else if (seed.kind === "pair") count = totals(seed.nights).n;
  else count = roots.reduce((a, r) => a + r.tip.n, 0);
  return (
    <>
      <b>{count.toLocaleString("en-US")}</b> {seed.unit}
      {seed.kind === "ghost" && seed.facts[0]?.unit === "seasons" && " tested"}
      {seed.kind !== "ghost" && (
        <>
          {" · "}
          <b>{settled}</b>
          {seed.state === "trial" && planned
            ? ` of ${planned} nights`
            : seed.id === "pools"
              ? " nights replayed"
              : settled === 1
                ? " night"
                : " nights"}
        </>
      )}
    </>
  );
}

function spoken({ seed, roots }: Shown): string {
  let a = `${seed.name}. ${seed.change}. `;
  if (seed.state === "trial")
    a += `On trial since ${dayLabel(seed.start)}, ${seed.verdict ? `verdict ${dayLabel(seed.verdict)}` : "no verdict date"}. `;
  if (seed.state === "sprouted" && seed.state_date)
    a += `Sprouted ${dayLabel(seed.state_date)}, now in the picks. `;
  if (seed.state === "dropped" && seed.state_date)
    a += `Dropped ${dayLabel(seed.state_date)}. `;
  for (const r of roots) {
    if (r.tip.gap === null) continue;
    a += `${r.label ? `${r.label}: ` : ""}${seed.said_label} ${pct(r.tip.p)}, ${seed.happened_label} ${pct(r.tip.w / r.tip.n)}, ${signed(r.tip.gap)} points from the bar, ${r.firm ? "clear of the bar" : "still crosses the bar"}. `;
  }
  if (!roots.length && seed.kind !== "ghost") a += "No settled nights yet. ";
  return `${a}Open details.`;
}

/* ---------------- drawing ---------------- */

interface Geom {
  w: number;
  h: number;
  d0: number;
  d1: number;
  step: number;
  x: (d: number) => number;
  y: (g: number) => number;
  mid: number;
  top: number;
  bot: number;
}

function geom(
  w: number,
  h: number,
  d0: number,
  d1: number,
  padL = 12,
  padR = 16,
): Geom {
  const step = (w - padL - padR) / (d1 - d0);
  const x = (d: number) => padL + (d - d0) * step;
  const mid = h / 2;
  const k = (h / 2 - 10) / GAP_SCALE;
  const y = (g: number) =>
    mid - Math.max(-GAP_SCALE, Math.min(GAP_SCALE, g)) * k;
  return {
    w,
    h,
    d0,
    d1,
    step,
    x,
    y,
    mid,
    top: y(GAP_SCALE),
    bot: y(-GAP_SCALE),
  };
}

function smooth(pts: [number, number][]): string {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** A hand-drawn ring: a wobbly loop that overshoots where it began. */
function penRing(cx: number, cy: number, r: number): string {
  const pts: [number, number][] = [];
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = -2.3 + t * 1.12 * Math.PI * 2;
    const rr = r * (1 + 0.07 * Math.sin(a * 2 + 0.6) + 0.05 * t);
    pts.push([cx + Math.cos(a) * rr * 1.06, cy + Math.sin(a) * rr * 0.94]);
  }
  return smooth(pts);
}

const textWidth = (s: string, size = 12.5) => s.length * size * 0.55;

function Calendar({
  win,
  today,
  marks,
  padL,
  padR,
}: {
  win: { d0: number; d1: number };
  today: string;
  marks?: number[];
  padL?: number;
  padR?: number;
}) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const g = w ? geom(w, 10, win.d0, win.d1, padL, padR) : null;
  const at = marks ?? (win.d0 < -8 ? [-10, -5, 5, 10, 14] : [-5, 5, 10]);
  const detail = !!marks;
  return (
    <div className={detail ? "sd-dx" : "sd-cal"} ref={ref} aria-hidden="true">
      {g && (
        <svg viewBox={`0 0 ${w} ${h}`}>
          {at
            .filter(
              (d) =>
                d >= win.d0 && d <= win.d1 && Math.abs(g.x(d) - g.x(0)) >= 58,
            )
            .map((d, i, all) => (
              <text
                key={d}
                x={g.x(d)}
                y={detail ? 18 : h - 10}
                className="sd-t"
                textAnchor={
                  i === all.length - 1 && g.x(d) > w - 30 ? "end" : "middle"
                }
              >
                {labelAt(d, today)}
              </text>
            ))}
          <text
            x={g.x(0)}
            y={detail ? 18 : h - 10}
            className="sd-tnow"
            textAnchor="middle"
          >
            {labelAt(0, today)}
          </text>
          {!detail && (
            <line
              x1={g.x(0)}
              x2={g.x(0)}
              y1={h - 4}
              y2={h + 2}
              className="sd-now"
            />
          )}
        </svg>
      )}
    </div>
  );
}

interface LaneOpts {
  shown: Shown;
  today: string;
  win: { d0: number; d1: number };
  ruler?: boolean;
  detail?: boolean;
  need?: number | null;
  hot?: number | null;
  onPlace?: (el: HTMLElement, width: number) => void;
  /** a dropped idea's path: drawn over its seasons (or nights) instead of the calendar */
  path?: SeedPath | null;
}

/** One seed's lane: its root of light from where it went in to tonight, then the hollow nights ahead. */
function Lane(props: LaneOpts) {
  const { detail, onPlace } = props;
  const [ref, w, h] = useSize<HTMLDivElement>();
  useLayoutEffect(() => {
    if (onPlace && ref.current && w) onPlace(ref.current, w);
  });
  return (
    <div
      className={detail ? "sd-dchart" : "sd-lane"}
      ref={ref}
      role={detail ? "img" : undefined}
      aria-label={
        detail ? spoken(props.shown).replace(" Open details.", "") : undefined
      }
      aria-hidden={detail ? undefined : true}
    >
      {w > 0 &&
        h > 0 &&
        (props.path ? (
          <PathArt {...props} path={props.path} w={w} h={h} />
        ) : (
          <LaneArt {...props} w={w} h={h} />
        ))}
    </div>
  );
}

function LaneArt({
  shown,
  today,
  win,
  ruler,
  detail,
  need,
  hot,
  w,
  h,
}: LaneOpts & { w: number; h: number }) {
  const { seed, roots, ringed, penned } = shown;
  const padL = detail ? 44 : 12;
  const padR = detail ? 18 : 16;
  const g = geom(w, h, win.d0, win.d1, padL, padR);
  const xNow = g.x(0);
  const startD = dayIndex(seed.start, today) - 0.5;
  const cut = startD < g.d0 + 0.2;
  const xs = cut ? padL : g.x(startD);
  const light =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "light";
  const la = light ? 2.4 : 1;
  const id = `sd-${seed.id}${detail ? "-d" : ""}`;
  const trial = seed.state === "trial";
  const sprouted = seed.state === "sprouted";
  const dropped = seed.state === "dropped";
  const verdictD = seed.verdict ? dayIndex(seed.verdict, today) : null;
  // a dropped seed ends where it was dropped: its cross sits on that night
  const xDrop =
    dropped && seed.state_date
      ? Math.max(
          padL + 14,
          Math.min(xNow, g.x(dayIndex(seed.state_date, today))),
        )
      : xNow;
  // a rate seed dropped early ends its root, its marks and its number on the night it was dropped
  const xEnd = dropped && seed.kind !== "ghost" ? xDrop : xNow;
  const seasons =
    seed.kind === "ghost" && seed.facts[0]?.unit === "seasons"
      ? seed.facts[0]
      : null;
  const helped = seasons ? Math.round(seasons.happened * seasons.n) : 0;
  const gapS = detail ? 15 : 11;
  // the seasons a dropped idea was tested on sit between its cross and Now (they are behind us, not
  // nights ahead): tighter, then in rows, when the room is short
  const seasonMark = (i: number) => {
    const r = detail ? 4 : 3.2;
    const n = seasons?.n ?? 0;
    const x0 = xDrop + 16;
    const room = xNow - 10 - x0;
    const minGap = 2 * r + 3;
    if (n <= 1 || room < minGap * 2) return { x: x0 + i * gapS, y: g.mid, r };
    const gap = Math.max(minGap, Math.min(gapS, room / (n - 1)));
    const perRow = Math.floor(room / gap) + 1;
    const rows = Math.ceil(n / perRow);
    const row = Math.floor(i / perRow);
    const lead = 2 * r + 4;
    return {
      x: x0 + (i % perRow) * gap,
      y: g.mid + (row - (rows - 1) / 2) * lead,
      r,
    };
  };

  const past: ReactNode[] = [];
  const tip: ReactNode[] = [];
  const labels: {
    y: number;
    gap: number;
    firm: boolean;
    name: string | null;
    tipY: number;
  }[] = [];

  roots.forEach((root, ri) => {
    const pts = root.points.map((r) => ({ ...r }));
    const last = pts[pts.length - 1];
    if (last.d < 0 && !dropped) pts.push({ ...last, d: 0 });
    const vis = pts.filter((r) => r.d >= g.d0 - 0.01);
    if (!vis.length) return;
    const X = (r: { d: number }) => g.x(r.d);
    const open = { d: startD, gap: null, lo: -999, hi: 999, n: 0 };
    const src = cut ? (pts[pts.indexOf(vis[0]) - 1] ?? open) : open;
    const hiY = (r: { gap: number | null; hi: number }) =>
      g.y(r.gap === null ? GAP_SCALE + 10 : r.hi);
    const loY = (r: { gap: number | null; lo: number }) =>
      g.y(r.gap === null ? -GAP_SCALE - 10 : r.lo);
    const upper: [number, number][] = [
      [xs, hiY(src)],
      ...vis.map((r): [number, number] => [X(r), hiY(r)]),
    ];
    const lower: [number, number][] = [
      [xs, loY(src)],
      ...vis.map((r): [number, number] => [X(r), loY(r)]),
    ];
    const poly = `${upper.map((p) => p.join(",")).join(" ")} ${[...lower]
      .reverse()
      .map((p) => p.join(","))
      .join(" ")}`;
    const span = Math.max(1, xNow - xs);
    const stop = (x: number, n: number, k: string) => (
      <stop
        key={k}
        offset={Math.max(0, Math.min(1, (x - xs) / span))}
        style={{
          stopColor: "rgb(var(--lamp))",
          stopOpacity: Math.min(0.85, (0.05 + 0.22 * evidence(n)) * la),
        }}
      />
    );
    const core = vis.filter((r) => r.gap !== null);
    const cpts: [number, number][] = core.map((r) => [X(r), g.y(r.gap ?? 0)]);
    if (cpts.length === 1)
      cpts.unshift([Math.max(xs, cpts[0][0] - g.step * 0.6), cpts[0][1]]);
    const edge = (arr: [number, number][]) => {
      let d = "";
      for (let i = 0; i < arr.length - 1; i++) {
        const [x1, y1] = arr[i];
        const [x2, y2] = arr[i + 1];
        const out1 = y1 <= g.top + 0.5 || y1 >= g.bot - 0.5;
        const out2 = y2 <= g.top + 0.5 || y2 >= g.bot - 0.5;
        if (out1 && out2) continue;
        d += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }
      return d;
    };
    const tr = core.filter((r) => !(r.d === 0 && last.d < 0));
    past.push(
      <g key={`r${ri}`}>
        <defs>
          <linearGradient
            id={`${id}-g${ri}`}
            gradientUnits="userSpaceOnUse"
            x1={xs}
            x2={xNow}
            y1={0}
            y2={0}
          >
            {stop(xs, src.n, "s")}
            {vis.map((r, i) => stop(X(r), r.n, `v${i}`))}
          </linearGradient>
          <clipPath id={`${id}-c${ri}`}>
            <polygon points={poly} />
          </clipPath>
          <filter
            id={`${id}-f${ri}`}
            x="-20%"
            y="-50%"
            width="140%"
            height="200%"
          >
            <feGaussianBlur stdDeviation={detail ? 7 : 5} />
          </filter>
        </defs>
        <polygon points={poly} fill={`url(#${id}-g${ri})`} />
        {cpts.length > 0 && (
          <g clipPath={`url(#${id}-c${ri})`}>
            <polyline
              points={cpts.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke="rgb(var(--lamp))"
              strokeWidth={detail ? 26 : 18}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={Math.min(0.9, (0.16 + 0.3 * evidence(last.n)) * la)}
              filter={`url(#${id}-f${ri})`}
            />
          </g>
        )}
        <path d={edge(upper)} className="sd-edge" />
        <path d={edge(lower)} className="sd-edge" />
        {tr.length > 1 && (
          <polyline
            points={tr.map((r) => `${X(r)},${g.y(r.gap ?? 0)}`).join(" ")}
            className="sd-core"
          />
        )}
        {tr.slice(0, last.d < 0 ? tr.length : -1).map((r) => (
          <circle
            key={r.d}
            cx={X(r)}
            cy={g.y(r.gap ?? 0)}
            r={detail ? 2.6 : 2}
            className="sd-dot"
          />
        ))}
        {last.d < 0 && tr.length > 0 && (
          <line
            x1={X(tr[tr.length - 1])}
            x2={xEnd}
            y1={g.y(last.gap ?? 0)}
            y2={g.y(last.gap ?? 0)}
            className="sd-carry"
          />
        )}
      </g>,
    );
    const firm = root.firm || sprouted;
    const yh = g.y(root.tip.hi);
    const ylo = g.y(root.tip.lo);
    if (firm) {
      tip.push(
        <line
          key={`e${ri}`}
          x1={xEnd}
          x2={xEnd}
          y1={yh}
          y2={ylo}
          className="sd-beam"
        />,
      );
      for (const yy of [yh, ylo])
        if (yy > g.top + 1 && yy < g.bot - 1)
          tip.push(
            <line
              key={`c${ri}${yy}`}
              x1={xEnd - 4}
              x2={xEnd + 4}
              y1={yy}
              y2={yy}
              className="sd-cap"
            />,
          );
    } else {
      tip.push(
        <line
          key={`e${ri}`}
          x1={xEnd}
          x2={xEnd}
          y1={yh}
          y2={ylo}
          className="sd-thin"
        />,
      );
    }
    const ty = g.y(root.tip.gap ?? 0);
    labels.push({
      y: ty,
      gap: root.tip.gap ?? 0,
      firm,
      name: root.label,
      tipY: ty,
    });
  });

  // gap numbers just past the edge, kept apart and off the hollow rings of the bar
  const lx = xEnd + (sprouted ? (detail ? 22 : 18) : 10);
  labels.sort((a, b) => a.y - b.y);
  for (const L of labels)
    if (Math.abs(L.y - g.mid) < 12) L.y = L.gap >= 0 ? g.mid - 12 : g.mid + 14;
  const arcOn =
    detail &&
    need != null &&
    verdictD != null &&
    labels[0] &&
    Math.abs(labels[0].tipY - g.mid) >= 16;
  if (arcOn) for (const L of labels) L.y += L.gap < 0 ? 17 : -17;
  for (let i = 1; i < labels.length; i++)
    if (labels[i].y - labels[i - 1].y < 17) labels[i].y = labels[i - 1].y + 17;

  const ahead: ReactNode[] = [];
  if (trial) {
    const end = verdictD ?? Math.floor(g.d1);
    for (let d = 1; d < end + (verdictD ? 0 : 1); d++) {
      if (d > g.d1) break;
      const op = verdictD
        ? 1
        : Math.max(0.12, 1 - ((d - 1) / Math.max(1, end - 1)) * 0.9);
      ahead.push(
        <circle
          key={d}
          cx={g.x(d)}
          cy={g.mid}
          r={detail ? 3 : 2.4}
          className="sd-ring"
          opacity={op}
        />,
      );
    }
    if (verdictD != null && verdictD <= g.d1 + 0.01 && seed.verdict) {
      const nearR = g.x(verdictD) + 22 > w;
      ahead.push(
        <circle
          key="v"
          cx={g.x(verdictD)}
          cy={g.mid}
          r={detail ? 7 : 5.5}
          className="sd-verdict"
        />,
      );
      ahead.push(
        <text
          key="vt"
          x={nearR ? w - 6 : g.x(verdictD)}
          y={g.mid + 23}
          className="sd-tb sd-knock"
          textAnchor={nearR ? "end" : "middle"}
        >
          {dayLabel(seed.verdict)}
        </text>,
      );
    } else if (verdictD == null) {
      ahead.push(
        <text
          key="open"
          x={g.x(g.d1)}
          y={g.mid - 12}
          className="sd-t sd-knock"
          textAnchor="end"
        >
          Open
        </text>,
      );
    }
  }
  if (sprouted) {
    ahead.push(
      <line
        key="in"
        x1={xNow}
        x2={g.x(g.d1) + 6}
        y1={g.mid}
        y2={g.mid}
        className="sd-in"
      />,
    );
    ahead.push(
      <text
        key="int"
        x={g.x(g.d1) + 4}
        y={g.mid - 10}
        className="sd-t sd-knock"
        textAnchor="end"
      >
        In the picks
      </text>,
    );
  }

  const startLabel = dayLabel(seed.start);
  const inside = cut || xs < 58;
  const slx = cut ? xs + 12 : inside ? xs + 7 : xs - 6;
  const slw = textWidth(startLabel);
  const slLeft = inside ? slx : slx - slw;

  const pen: ReactNode[] = [];
  if (sprouted && ringed && labels[0])
    pen.push(
      <path
        key="ring"
        d={penRing(xNow, labels[0].tipY, detail ? 15 : 12)}
        className="sd-pen"
        pathLength={1}
      />,
    );
  if (dropped && penned) {
    const cx = xDrop;
    const cy = g.mid;
    pen.push(
      <path
        key="corr"
        d={`M${cx - 22} ${cy + 10} C ${cx - 6} ${cy + 4}, ${cx + 10} ${cy - 6}, ${cx + 30} ${cy - 15}`}
        className="sd-pen"
        pathLength={1}
      />,
      <text key="w" x={cx + 35} y={cy - 12} className="sd-penw">
        dropped
      </text>,
    );
  }
  if (arcOn && verdictD != null && need != null) {
    const y0 = g.y(roots[0]?.tip.gap ?? 0);
    const xv = g.x(verdictD);
    const up = y0 > g.mid ? -1 : 1;
    const D = xv - xNow;
    const dy = Math.abs(y0 - g.mid);
    const words =
      need > 1
        ? `out of reach by ${dayLabel(seed.verdict as string)}`
        : `needs ${Math.round(need * 100)}% from here`;
    pen.push(
      <path
        key="arc"
        d={`M${xNow + 7} ${y0 + up * 2} C ${xNow + D * 0.4} ${y0 + up}, ${xv - D * 0.12} ${y0 + up * dy * 0.45}, ${xv - 5} ${g.mid - up * 6}`}
        className="sd-pen"
        pathLength={1}
      />,
      <text
        key="aw"
        x={xv + 8}
        y={g.mid - (up < 0 ? 14 : 20)}
        className="sd-penw"
        textAnchor="end"
      >
        {words}
      </text>,
    );
  }

  return (
    <>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-base" aria-hidden="true">
        {[-20, 0, 20].map((v) => (
          <g key={v}>
            <line
              x1={0}
              x2={v ? 4 : 6}
              y1={g.y(v)}
              y2={g.y(v)}
              className="sd-tick"
              opacity={v ? 0.6 : 1}
            />
            {ruler && seed.kind !== "ghost" && (
              <text x={9} y={g.y(v) + 4} className="sd-t">
                {v ? signed(v) : "0"}
              </text>
            )}
          </g>
        ))}
        {detail &&
          Array.from(
            { length: Math.floor(g.d1) - Math.ceil(g.d0) + 1 },
            (_, i) => Math.ceil(g.d0) + i,
          ).map((d) => (
            <line
              key={d}
              x1={g.x(d)}
              x2={g.x(d)}
              y1={h - 5}
              y2={h}
              className="sd-tick"
              opacity={0.5}
            />
          ))}
        <line x1={xNow} x2={xNow} y1={0} y2={h} className="sd-now" />
      </svg>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="sd-l-past"
        style={{ ["--cut" as string]: `${Math.max(0, w - xs)}px` }}
        aria-hidden="true"
      >
        {seed.kind !== "ghost" && (
          <line x1={xs} x2={xEnd} y1={g.mid} y2={g.mid} className="sd-bar" />
        )}
        {seed.kind === "ghost" &&
        seed.start === seed.state_date ? null : cut ? (
          [0, 5].map((dx) => (
            <line
              key={dx}
              x1={xs + dx - 3}
              x2={xs + dx + 3}
              y1={g.mid + 7}
              y2={g.mid - 7}
              className="sd-cutmark"
            />
          ))
        ) : (
          <line
            x1={xs}
            x2={xs}
            y1={g.top - 6}
            y2={g.bot + 6}
            className="sd-source"
          />
        )}
        {seed.kind === "ghost" && !seasons && xDrop > xs && (
          <line
            x1={xs}
            x2={xDrop}
            y1={g.mid}
            y2={g.mid}
            className="sd-deadroot"
          />
        )}
        {seasons &&
          Array.from({ length: seasons.n }, (_, i) => {
            const { x, y: cy, r } = seasonMark(i);
            return i < helped ? (
              <circle key={i} cx={x} cy={cy} r={r} className="sd-sprout" />
            ) : (
              <path
                key={i}
                d={`M${x - r} ${cy - r}L${x + r} ${cy + r}M${x + r} ${cy - r}L${x - r} ${cy + r}`}
                className="sd-x is-thin"
              />
            );
          })}
        {past}
        {!detail && (
          <>
            <rect
              x={slLeft - 4}
              y={5}
              width={slw + 8}
              height={18}
              rx={4}
              className="sd-floor"
            />
            <text
              x={slx}
              y={18}
              className="sd-t"
              textAnchor={inside ? "start" : "end"}
            >
              {startLabel}
            </text>
          </>
        )}
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-ahead" aria-hidden="true">
        {ahead}
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-tip" aria-hidden="true">
        {tip}
        {seed.kind !== "ghost" && !(dropped && xEnd !== xNow) && (
          <circle cx={xNow} cy={g.mid} r={detail ? 5 : 4} className="sd-said" />
        )}
        {labels.map((L, i) =>
          sprouted ? (
            <circle
              key={i}
              cx={xNow}
              cy={L.tipY}
              r={detail ? 6 : 5}
              className="sd-sprout"
            />
          ) : (
            <circle
              key={i}
              cx={xEnd}
              cy={L.tipY}
              r={detail ? 5.5 : 4.5}
              className="sd-hap"
            />
          ),
        )}
        {labels.map((L, i) => (
          <text
            key={`t${i}`}
            x={lx}
            y={Math.max(g.top + 10, Math.min(g.bot - 2, L.y)) + 5}
            className={`sd-gapn ${L.firm ? "is-firm" : "is-soft"}`}
          >
            {signed(L.gap)}
            {L.name && (
              <tspan className="sd-sub" dx={5}>
                {L.name}
              </tspan>
            )}
          </text>
        ))}
        {dropped && (
          <path
            d={`M${xDrop - 5} ${g.mid - 5}L${xDrop + 5} ${g.mid + 5}M${xDrop + 5} ${g.mid - 5}L${xDrop - 5} ${g.mid + 5}`}
            className="sd-x"
          />
        )}
        {hot != null && (
          <line
            x1={g.x(hot)}
            x2={g.x(hot)}
            y1={6}
            y2={h - 6}
            className="sd-hotline"
          />
        )}
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-pen" aria-hidden="true">
        {pen}
      </svg>
    </>
  );
}

/** Where a path's steps sit across its lane, and where it ends (the drop). */
function pathGeom(
  w: number,
  h: number,
  k: number,
  scale: number,
  detail?: boolean,
) {
  const padL = detail ? 20 : 14;
  const tail = detail ? 150 : 136;
  const x0 = padL + (detail ? 14 : 10);
  const x1 = Math.max(x0 + 1, w - tail);
  const step = k > 1 ? (x1 - x0) / (k - 1) : 0;
  const x = (i: number) => (k > 1 ? x0 + i * step : (x0 + x1) / 2);
  const top = detail ? 30 : 30;
  const bot = detail ? 30 : 20;
  const mid = top + (h - top - bot) / 2;
  const half = (h - top - bot) / 2;
  const y = (v: number) =>
    mid - Math.max(-1.08, Math.min(1.08, v / scale)) * half;
  return {
    x,
    y,
    mid,
    step,
    end: Math.min(w - 92, x(k - 1) + Math.max(26, Math.min(44, step))),
    x0,
  };
}

/**
 * A dropped idea's whole life in its lane: each season it was tested on (or night it ran) at what it
 * got, against the dotted line it needed; its root is the running average with the band those steps
 * allow, and it dies at the cross where it was dropped.
 */
function PathArt({
  shown,
  path,
  detail,
  hot,
  w,
  h,
}: LaneOpts & { path: SeedPath; w: number; h: number }) {
  const { seed, penned } = shown;
  const k = path.steps.length;
  const P = pathGeom(w, h, k, path.scale, detail);
  const light =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "light";
  const la = light ? 2.4 : 1;
  const id = `sd-${seed.id}-p${detail ? "-d" : ""}`;
  const last = path.steps[k - 1];
  const xs = path.steps.map((_, i) => P.x(i));
  const xa = xs[0] - (k > 1 ? 0 : 14);
  const upper: [number, number][] = [
    [xa, P.y(path.steps[0].hi)],
    ...path.steps.map((r, i): [number, number] => [xs[i], P.y(r.hi)]),
  ];
  const lower: [number, number][] = [
    [xa, P.y(path.steps[0].lo)],
    ...path.steps.map((r, i): [number, number] => [xs[i], P.y(r.lo)]),
  ];
  const poly = `${upper.map((p) => p.join(",")).join(" ")} ${[...lower]
    .reverse()
    .map((p) => p.join(","))
    .join(" ")}`;
  const span = Math.max(1, xs[k - 1] - xa);
  const r = detail ? 4 : 3.2;
  const unit = seed.point_unit;
  const endY = P.y(last.run);
  const labelY =
    Math.abs(endY - P.mid) < 12
      ? last.run >= 0
        ? P.mid - 12
        : P.mid + 14
      : endY;
  // step names under the lane: first and last, and in a sheet every one there is room for
  const room = detail ? 48 : 1e9;
  const every = Math.max(1, Math.ceil(room / Math.max(1, P.step)));
  const ticks = path.steps
    .map((st, i) => ({ st, i }))
    .filter(
      ({ i }) =>
        i === 0 ||
        i === k - 1 ||
        (i % every === 0 && (k - 1 - i) * P.step >= room),
    );
  return (
    <>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-base" aria-hidden="true">
        <line x1={xa} x2={P.end} y1={P.mid} y2={P.mid} className="sd-bar" />
        {hot != null && hot < k && (
          <line
            x1={xs[hot]}
            x2={xs[hot]}
            y1={22}
            y2={h - 6}
            className="sd-hotline"
          />
        )}
        {ticks.map(({ st, i }) => (
          <text
            key={st.label}
            x={xs[i]}
            y={h - 5}
            className="sd-t"
            textAnchor={
              detail || k === 1 ? "middle" : i === 0 ? "start" : "end"
            }
            dx={detail || k === 1 ? 0 : i === 0 ? -4 : 4}
          >
            {stepLabel(st.label)}
          </text>
        ))}
        {seed.point_label && (
          <text x={detail ? 14 : 10} y={18} className="sd-t">
            {seed.point_label}
          </text>
        )}
      </svg>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="sd-l-past"
        style={{ ["--cut" as string]: `${Math.max(0, w - xa)}px` }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={`${id}-g`}
            gradientUnits="userSpaceOnUse"
            x1={xa}
            x2={xs[k - 1]}
            y1={0}
            y2={0}
          >
            <stop
              offset={0}
              style={{ stopColor: "rgb(var(--lamp))", stopOpacity: 0.05 * la }}
            />
            {path.steps.map((_, i) => (
              <stop
                key={i}
                offset={Math.max(0, Math.min(1, (xs[i] - xa) / span))}
                style={{
                  stopColor: "rgb(var(--lamp))",
                  stopOpacity: Math.min(
                    0.85,
                    (0.06 + 0.2 * Math.sqrt((i + 1) / Math.max(k, 8))) * la,
                  ),
                }}
              />
            ))}
          </linearGradient>
        </defs>
        <polygon points={poly} fill={`url(#${id}-g)`} />
        <polyline
          points={upper.map((p) => p.join(",")).join(" ")}
          className="sd-edge"
        />
        <polyline
          points={lower.map((p) => p.join(",")).join(" ")}
          className="sd-edge"
        />
        {k > 1 && (
          <polyline
            points={path.steps
              .map((st, i) => `${xs[i]},${P.y(st.gap)}`)
              .join(" ")}
            className="sd-link"
          />
        )}
        <polyline
          points={path.steps
            .map((st, i) => `${xs[i]},${P.y(st.run)}`)
            .join(" ")}
          className="sd-core"
        />
        <line
          x1={xs[k - 1]}
          x2={P.end}
          y1={endY}
          y2={endY}
          className="sd-carry"
        />
        {path.steps.map((st, i) =>
          st.helped ? (
            <circle
              key={st.label}
              cx={xs[i]}
              cy={P.y(st.gap)}
              r={r}
              className="sd-sprout"
            />
          ) : (
            <path
              key={st.label}
              d={`M${xs[i] - r} ${P.y(st.gap) - r}L${xs[i] + r} ${P.y(st.gap) + r}M${xs[i] + r} ${P.y(st.gap) - r}L${xs[i] - r} ${P.y(st.gap) + r}`}
              className="sd-x is-thin"
            />
          ),
        )}
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-tip" aria-hidden="true">
        <circle cx={P.end} cy={P.mid} r={detail ? 5 : 4} className="sd-said" />
        <path
          d={`M${P.end - 5} ${endY - 5}L${P.end + 5} ${endY + 5}M${P.end + 5} ${endY - 5}L${P.end - 5} ${endY + 5}`}
          className="sd-x"
        />
        <text
          x={P.end + 11}
          y={labelY + 5}
          className={`sd-gapn ${path.firm ? "is-firm" : "is-soft"}`}
        >
          {inUnit(last.run + path.need, unit)}
        </text>
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} className="sd-l-pen" aria-hidden="true">
        {penned && (
          <>
            <path
              d={`M${P.end - 24} ${endY + 12} C ${P.end - 8} ${endY + 6}, ${P.end + 8} ${endY - 6}, ${P.end + 26} ${endY - 16}`}
              className="sd-pen"
              pathLength={1}
            />
            <text x={P.end + 30} y={endY - 14} className="sd-penw">
              dropped
            </text>
          </>
        )}
      </svg>
    </>
  );
}

/* ---------------- the sheet ---------------- */

function Marks({ marks, small }: { marks: boolean[]; small?: boolean }) {
  return (
    <>
      {marks.map((m, i) => (
        <span
          key={i}
          className={`sd-g sd-m ${m ? "sd-g-good" : "sd-g-bad"}${small ? " is-sm" : ""}`}
          aria-hidden="true"
        />
      ))}
    </>
  );
}

function units(u: number | null | undefined): string | null {
  if (u == null) return null;
  return `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(2)} u`;
}

function NightRows({
  seed,
  today,
  onHot,
}: {
  seed: Seed;
  today: string;
  onHot: (d: number | null) => void;
}) {
  const byDate = new Map<string, SeedNight[]>();
  for (const q of seed.nights)
    byDate.set(q.date, [...(byDate.get(q.date) ?? []), q]);
  const rows = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
  const planned = seed.verdict ? dayIndex(seed.verdict, today) : null;
  const tonightSettled = rows.some(([d]) => dayIndex(d, today) === 0);
  return (
    <ol className="sd-core">
      {rows.map(([date, qs]) => {
        const d = dayIndex(date, today);
        const n = qs.reduce((a, q) => a + q.n, 0);
        const small = n > 20;
        return (
          <li
            key={date}
            onMouseEnter={() => onHot(d)}
            onMouseLeave={() => onHot(null)}
          >
            <span className="sd-dt">{dayLabel(date)}</span>
            <span className="sd-marks">
              {seed.kind === "groups" || seed.kind === "pair"
                ? qs.map((q) => (
                    <span key={q.group ?? "p"} className="sd-grp">
                      {seed.kind === "pair" && (
                        <>
                          <span className="sd-k">{seed.said_label}</span>
                          <Marks
                            marks={Array.from(
                              { length: q.a_n ?? 0 },
                              (_, i) => i < (q.a_w ?? 0),
                            )}
                          />
                          <span className="sd-k">{seed.happened_label}</span>
                        </>
                      )}
                      {seed.kind === "groups" && (
                        <span className="sd-k">{q.group}</span>
                      )}
                      <Marks marks={q.marks} small={q.n > 20} />
                    </span>
                  ))
                : qs.map((q) => (
                    <Marks key="m" marks={q.marks} small={small} />
                  ))}
            </span>
            <span className="sd-ct">
              {qs.map((q, i) => (
                <span key={i} className="sd-ctl">
                  <b>{q.w}</b> of {q.n}
                </span>
              ))}
              {qs.length === 1 && units(qs[0].units) && (
                <span className="sd-x">
                  {units(qs[0].units)?.replace("-", "−")}
                </span>
              )}
              {seed.kind === "pair" && qs[0] && (
                <span className="sd-x">
                  {qs[0].a_w} of {qs[0].a_n}
                </span>
              )}
            </span>
          </li>
        );
      })}
      {seed.state === "trial" && (
        <li className="is-future">
          <span className="sd-dt">
            {labelAt(tonightSettled ? 1 : 0, today)}
          </span>
          <span className="sd-marks">
            {Array.from(
              {
                length: Math.max(0, (planned ?? 7) - (tonightSettled ? 0 : -1)),
              },
              (_, i) => (
                <span key={i} className="sd-g sd-g-said" aria-hidden="true" />
              ),
            )}
          </span>
          <span className="sd-ct">
            {seed.verdict ? (
              <>
                Verdict <b>{dayLabel(seed.verdict)}</b>
              </>
            ) : (
              "Open"
            )}
          </span>
        </li>
      )}
    </ol>
  );
}

function PathRows({
  seed,
  path,
  onHot,
}: {
  seed: Seed;
  path: SeedPath;
  onHot: (i: number | null) => void;
}) {
  return (
    <ol className="sd-core">
      {path.steps.map((st, i) => (
        <li
          key={st.label}
          onMouseEnter={() => onHot(i)}
          onMouseLeave={() => onHot(null)}
        >
          <span className="sd-dt">{stepLabel(st.label)}</span>
          <span className="sd-marks">
            <span
              className={`sd-g sd-m ${st.helped ? "sd-g-good" : "sd-g-bad"}`}
              aria-label={st.helped ? "helped" : "did not help"}
            />
          </span>
          <span className="sd-ct">
            <span className="sd-ctl">
              <b>{inUnit(st.gap + path.need, seed.point_unit)}</b>
            </span>
            {st.n != null && <span className="sd-x">{st.n} games</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Facts({ seed }: { seed: Seed }) {
  if (!seed.facts.length) return null;
  const ghost = seed.kind === "ghost";
  return (
    <>
      <h3 className="sd-sect">On the record</h3>
      <div className="sd-facts">
        <div className="sd-fact is-head">
          <span />
          <span className="sd-n">
            <Key label={ghost ? "needed" : "said"} hollow />
          </span>
          <span className="sd-n">
            <Key label={ghost ? "got" : "happened"} />
          </span>
        </div>
        {seed.facts.map((f) => (
          <div key={f.label} className="sd-fact">
            <span className="sd-l">
              {f.label}
              {(f.unit ?? "%") !== "seasons" && (
                <>
                  {" "}
                  <b>{f.n.toLocaleString("en-US")}</b>
                </>
              )}
            </span>
            <span className="sd-n is-said">{factValue(f, "said")}</span>
            <span className="sd-n">{factValue(f, "happened")}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Sheet({
  shown,
  today,
  onClose,
}: {
  shown: Shown;
  today: string;
  onClose: () => void;
}) {
  const { seed, roots } = shown;
  const sheet = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    title.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key !== "Tab" || !sheet.current) return;
      const f = [
        ...sheet.current.querySelectorAll<HTMLElement>(
          'button, [href], [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (!f.length) return;
      const at = document.activeElement as HTMLElement | null;
      if (!at || !f.includes(at)) {
        e.preventDefault();
        (e.shiftKey ? f[f.length - 1] : f[0]).focus();
      } else if (e.shiftKey && at === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && at === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const startD = dayIndex(seed.start, today);
  const verdictD = seed.verdict ? dayIndex(seed.verdict, today) : null;
  const span = {
    d0: Math.min(startD, -6) - 1 + 0.2,
    d1: verdictD != null ? verdictD + 1 : 6,
  };
  const need = roots[0] ? needFromHere(seed, roots[0], today) : null;
  const t = seed.kind === "groups" ? null : totals(seed.nights);
  const marks = [startD, ...(verdictD != null ? [verdictD] : [])];
  return (
    <>
      <div className="sd-scrim" onClick={onClose} aria-hidden="true" />
      <section
        className="sd-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sd-sheet-title"
        ref={sheet}
      >
        <div className="sd-sheet-top">
          <button type="button" className="sd-btn" onClick={onClose}>
            <ArrowLeft size={18} aria-hidden="true" />
            Seeds
          </button>
          <span className="sd-when">
            {seed.state === "trial" ? (
              <>
                Verdict <b>{seed.verdict ? dayLabel(seed.verdict) : "open"}</b>
              </>
            ) : (
              <StateLine seed={seed} />
            )}
          </span>
        </div>
        <h2 id="sd-sheet-title" tabIndex={-1} ref={title}>
          {seed.name}
        </h2>
        <p className="sd-lead">{seed.change_long}</p>
        <p className="sd-barline">
          <span className="sd-k">
            <span className="sd-g sd-g-said" aria-hidden="true" />
            Bar
          </span>
          <span>{seed.bar}</span>
        </p>
        <StopLine seed={seed} />
        <div className="sd-big">
          <Figures shown={shown} />
          <p className="sd-ev">
            <Evidence seed={seed} roots={roots} />
            {t?.units != null && (
              <>
                {" · "}units <b>{units(t.units)?.replace(" u", "")}</b>
              </>
            )}
            <br />
            Since <b>{dayLabel(seed.start)}</b>
          </p>
        </div>
        <Lane
          shown={shown}
          today={today}
          win={span}
          ruler
          detail
          need={need}
          hot={hot}
          path={shown.path}
        />
        {!shown.path && (
          <Calendar
            win={span}
            today={today}
            marks={marks.filter((d) => d !== 0)}
            padL={44}
            padR={18}
          />
        )}
        {shown.path && (
          <>
            <h3 className="sd-sect">
              {/^\d{4}-/.test(shown.path.steps[0].label)
                ? "Night by night"
                : "Season by season"}
            </h3>
            <PathRows seed={seed} path={shown.path} onHot={setHot} />
          </>
        )}
        {seed.nights.length > 0 && (
          <>
            <h3 className="sd-sect">Night by night</h3>
            <NightRows seed={seed} today={today} onHot={setHot} />
          </>
        )}
        <Facts seed={seed} />
      </section>
    </>
  );
}

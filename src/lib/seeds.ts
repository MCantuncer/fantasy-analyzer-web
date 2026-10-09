import type { components } from "../api/schema";

/**
 * Seeds: the engine ideas on trial before they touch the picks (api app/seeds.py, Can 2026-11-30:
 * "Can we see any progress? Like seeds give some 'roots'"). The server sends each seed's settled
 * nights; this turns them into the page's roots: per night the running gap to the seed's bar and the
 * band the evidence allows (90%), so a seed with two nights draws wide and faint, never as a win.
 */
type RawSeed = components["schemas"]["Seed"];
type RawNight = components["schemas"]["SeedNight"];
type RawFact = components["schemas"]["SeedFact"];
export type SeedNight = Omit<RawNight, "marks"> & { marks: boolean[] };
export type SeedFact = Omit<RawFact, "unit"> & { unit: string };
export type SeedPoint = components["schemas"]["SeedPoint"];
export type Seed = Omit<RawSeed, "nights" | "facts" | "points"> & {
  nights: SeedNight[];
  facts: SeedFact[];
  points: SeedPoint[];
};
export type SeedsBody = components["schemas"]["Seeds"];

/** The server's seeds with every list and unit filled in. */
export function seedsOf(body: SeedsBody): Seed[] {
  return body.seeds.map((s) => ({
    ...s,
    nights: (s.nights ?? []).map((q) => ({ ...q, marks: q.marks ?? [] })),
    facts: (s.facts ?? []).map((f) => ({ ...f, unit: f.unit ?? "%" })),
    points: s.points ?? [],
  }));
}

/** One scale for every seed: points from its own bar, up = clears it. */
export const GAP_SCALE = 40;
const Z = 1.645; // 90% band

/** A night on the calendar: d = nights from tonight (0), negative behind. */
export interface RootPoint {
  d: number;
  /** bets so far */
  n: number;
  w: number;
  /** running bar (said or needed), 0-1; pair seeds: the old way's rate */
  p: number;
  /** happened minus bar, in whole points as the figures show them; null before any evidence */
  gap: number | null;
  lo: number;
  hi: number;
}

export interface Root {
  label: string | null;
  points: RootPoint[];
  tip: RootPoint;
  /** the band at Now is clear of the bar: the gap is real */
  firm: boolean;
}

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Nights from `today` to `iso` (both NBA dates). */
export function dayIndex(iso: string, today: string): number {
  return Math.round((utc(iso) - utc(today)) / DAY);
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** "Nov 30" for an ISO date. */
export function dayLabel(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "Nov 30" for the night `d` nights from today. */
export function labelAt(d: number, today: string): string {
  return dayLabel(new Date(utc(today) + d * DAY).toISOString());
}

/** Wilson band for w of n, as rates. */
export function wilson(w: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const p = w / n;
  const z2 = Z * Z;
  const den = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / den;
  const h = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  return [c - h, c + h];
}

/** Agresti-Caffo band for b's rate minus a's, each [n, w]. */
export function diffBand(
  a: [number, number],
  b: [number, number],
): [number, number] {
  const p1 = (a[1] + 1) / (a[0] + 2);
  const p2 = (b[1] + 1) / (b[0] + 2);
  const se = Math.sqrt(
    (p1 * (1 - p1)) / (a[0] + 2) + (p2 * (1 - p2)) / (b[0] + 2),
  );
  const d = p2 - p1;
  return [d - Z * se, d + Z * se];
}

const pts = (x: number) => Math.round(x * 100);

/** A rate seed's nights, running: what happened against the bar said on the same bets. */
export function rateRoot(
  nights: SeedNight[],
  today: string,
  label: string | null = null,
): Root | null {
  let n = 0;
  let w = 0;
  let s = 0;
  const points: RootPoint[] = [];
  for (const q of nights) {
    if (!q.n) continue;
    n += q.n;
    w += q.w;
    s += (q.said ?? 0) * q.n;
    const p = s / n;
    const [lo, hi] = wilson(w, n);
    points.push({
      d: dayIndex(q.date, today),
      n,
      w,
      p,
      gap: pts(w / n) - pts(p),
      lo: (lo - p) * 100,
      hi: (hi - p) * 100,
    });
  }
  return finish(points, label);
}

/** A pair seed's nights: the new way's rate against the old way's on the same nights. */
export function pairRoot(nights: SeedNight[], today: string): Root | null {
  const a: [number, number] = [0, 0];
  const b: [number, number] = [0, 0];
  const points: RootPoint[] = [];
  for (const q of nights) {
    if (!q.n || !q.a_n) continue;
    a[0] += q.a_n;
    a[1] += q.a_w ?? 0;
    b[0] += q.n;
    b[1] += q.w;
    const [lo, hi] = diffBand(a, b);
    points.push({
      d: dayIndex(q.date, today),
      n: a[0] + b[0],
      w: b[1],
      p: a[1] / a[0],
      gap: pts(b[1] / b[0]) - pts(a[1] / a[0]),
      lo: lo * 100,
      hi: hi * 100,
    });
  }
  return finish(points, null);
}

function finish(points: RootPoint[], label: string | null): Root | null {
  if (!points.length) return null;
  const tip = points[points.length - 1];
  return { label, points, tip, firm: tip.lo > 0 || tip.hi < 0 };
}

/** The groups of a groups seed, in the order the server sends them. */
export function groupsOf(seed: Seed): string[] {
  const out: string[] = [];
  for (const q of seed.nights)
    if (q.group && !out.includes(q.group)) out.push(q.group);
  return out;
}

/** Every root of a seed (two for Winners / Totals), none for a seed judged on facts alone. */
export function rootsOf(seed: Seed, today: string): Root[] {
  if (seed.kind === "rate")
    return [rateRoot(seed.nights, today)].filter((r): r is Root => r !== null);
  if (seed.kind === "pair")
    return [pairRoot(seed.nights, today)].filter((r): r is Root => r !== null);
  if (seed.kind === "groups")
    return groupsOf(seed)
      .map((g) =>
        rateRoot(
          seed.nights.filter((q) => q.group === g),
          today,
          g,
        ),
      )
      .filter((r): r is Root => r !== null);
  return [];
}

/** Settled nights a seed has been judged on. */
export function nightsSettled(seed: Seed): number {
  return new Set(seed.nights.filter((q) => q.n > 0).map((q) => q.date)).size;
}

/** Nights from the first to the verdict, both in; null when open. */
export function nightsPlanned(seed: Seed): number | null {
  return seed.verdict ? dayIndex(seed.verdict, seed.start) + 1 : null;
}

/** How bright a root is: grows with the square root of its bets, full at 140. */
export const evidence = (n: number) => Math.min(1, Math.sqrt(n / 140));

/**
 * What a rate seed has to win over the nights left to reach its bar by the verdict, at its own pace so
 * far (bets per settled night). null when it already clears the bar, has no date or no pace yet.
 */
export function needFromHere(
  seed: Seed,
  root: Root,
  today: string,
): number | null {
  if (
    seed.kind !== "rate" ||
    seed.state !== "trial" ||
    !seed.verdict ||
    root.tip.gap === null ||
    root.tip.gap >= 0
  )
    return null;
  const left = dayIndex(seed.verdict, today) - (root.tip.d < 0 ? -1 : 0);
  const settled = nightsSettled(seed);
  if (left <= 0 || !settled) return null;
  const rest = Math.round((root.tip.n / settled) * left);
  if (rest <= 0) return null;
  return Math.max(0, (root.tip.p * (root.tip.n + rest) - root.tip.w) / rest);
}

/** "52%", "8.8%" (one decimal under 10), "−3" style signed points. */
export function pct(x: number): string {
  const v = x * 100;
  return v > 0 && v < 10 ? `${v.toFixed(1)}%` : `${Math.round(v)}%`;
}
export function signed(v: number): string {
  return v > 0 ? `+${Math.abs(v)}` : v < 0 ? `−${Math.abs(v)}` : "0";
}

/** Totals of a seed's nights (one group, or all). */
export function totals(nights: SeedNight[]) {
  let n = 0;
  let w = 0;
  let s = 0;
  let an = 0;
  let aw = 0;
  let units = 0;
  let hasUnits = false;
  for (const q of nights) {
    n += q.n;
    w += q.w;
    s += (q.said ?? 0) * q.n;
    an += q.a_n ?? 0;
    aw += q.a_w ?? 0;
    if (q.units != null) {
      units += q.units;
      hasUnits = true;
    }
  }
  return {
    n,
    w,
    said: n ? s / n : 0,
    an,
    aw,
    units: hasUnits ? Math.round(units * 100) / 100 : null,
  };
}

/** The day of the next verdict among seeds on trial, ISO, or null. */
export function nextVerdict(seeds: Seed[]): string | null {
  const v = seeds
    .filter((s) => s.state === "trial" && s.verdict)
    .map((s) => s.verdict as string)
    .sort();
  return v[0] ?? null;
}

/** One step of a dropped idea's path: what that season (or night) got, and the running root so far. */
export interface PathStep {
  label: string;
  /** what it got, minus the line it needed */
  gap: number;
  helped: boolean;
  /** running average of the gaps so far, and the 90% band the steps so far allow */
  run: number;
  lo: number;
  hi: number;
  n: number | null;
}

export interface SeedPath {
  steps: PathStep[];
  need: number;
  /** half the chart's height, in the seed's unit */
  scale: number;
  /** the band at the end is clear of the line it needed */
  firm: boolean;
}

/**
 * A dropped idea's path, step by step against the line it needed: each season's own result, and its
 * running average with the band the seasons so far allow (one season draws wide, never as a verdict).
 */
export function pathOf(seed: Seed): SeedPath | null {
  if (!seed.points.length) return null;
  const need = seed.need ?? 0;
  const gaps = seed.points.map((p) => p.value - need);
  const spread = Math.max(...gaps.map(Math.abs)) || 1;
  const steps: PathStep[] = [];
  let sum = 0;
  let sq = 0;
  gaps.forEach((gap, i) => {
    const k = i + 1;
    sum += gap;
    sq += gap * gap;
    const run = sum / k;
    const sd =
      k > 1 ? Math.sqrt(Math.max(0, (sq - k * run * run) / (k - 1))) : spread;
    const half = k > 1 ? (Z * sd) / Math.sqrt(k) : spread * 1.2;
    const p = seed.points[i];
    steps.push({
      label: p.label,
      gap,
      helped: p.helped,
      run,
      lo: run - half,
      hi: run + half,
      n: p.n ?? null,
    });
  });
  const end = steps[steps.length - 1];
  return { steps, need, scale: spread * 1.3, firm: end.hi < 0 || end.lo > 0 };
}

/** "−0.65 pts", "+0.23%": a path number in its own unit. */
export function inUnit(v: number, unit: string | null | undefined): string {
  const r = Math.abs(v) < 0.005 ? 0 : v;
  const num = `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;
  if (!unit) return num;
  return unit === "%" ? `${num}%` : `${num} ${unit}`;
}

/** "Nov 24" for a night, "21-22" for a season. */
export const stepLabel = (label: string) =>
  /^\d{4}-\d{2}-\d{2}/.test(label) ? dayLabel(label) : label;

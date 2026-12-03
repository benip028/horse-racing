import type { FootballMatch } from "@gikndue/hkjc-api";

export type FoPool = FootballMatch["foPools"][number];
export type FoLine = NonNullable<FoPool["lines"]>[number];

export function mainPoolLine(pool: FoPool | undefined): FoLine | null {
  if (!pool?.lines?.length) return null;
  return pool.lines.find((l) => l.main) ?? pool.lines[0] ?? null;
}

export function hadOdds(
  line: FoLine | null,
): { home: number; draw: number; away: number } | null {
  if (!line) return null;
  const parse = (key: "H" | "D" | "A") => {
    const raw = line.combinations.find((c) => c.str === key)?.currentOdds;
    const n = raw != null ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const home = parse("H");
  const draw = parse("D");
  const away = parse("A");
  if (home == null || draw == null || away == null) return null;
  return { home, draw, away };
}

export function hilOdds(line: FoLine | null): { over: number; under: number } | null {
  if (!line || line.combinations.length < 2) return null;
  let over: number | null = null;
  let under: number | null = null;
  for (const c of line.combinations) {
    const label = (c.selections[0]?.name_ch ?? c.str).toLowerCase();
    const n = Number(c.currentOdds);
    if (!Number.isFinite(n) || n <= 0) continue;
    if (label.includes("大") || c.str === "H" || c.str === "O") over = n;
    else if (label.includes("細") || label.includes("小") || c.str === "L")
      under = n;
  }
  if (over == null && line.combinations[0]) {
    over = Number(line.combinations[0].currentOdds);
  }
  if (under == null && line.combinations[1]) {
    under = Number(line.combinations[1].currentOdds);
  }
  if (
    !Number.isFinite(over!) ||
    !Number.isFinite(under!) ||
    over! <= 0 ||
    under! <= 0
  ) {
    return null;
  }
  return { over: over!, under: under! };
}
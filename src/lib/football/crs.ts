import type { FootballMatch } from "@gikndue/hkjc-api";
import { mainPoolLine } from "./pools";

export interface CrsQuote {
  scoreKey: string;
  label: string;
  home: number | null;
  away: number | null;
  odds: number;
}

/** 解析波膽 comb str，例如 01:01 → 1-1 */
export function parseCrsScoreStr(str: string): {
  home: number | null;
  away: number | null;
  label: string;
} {
  const trimmed = str.trim();
  const m = trimmed.match(/^(\d{1,2}):(\d{1,2})$/);
  if (m) {
    const home = Number(m[1]);
    const away = Number(m[2]);
    return { home, away, label: `${home}:${away}` };
  }
  return { home: null, away: null, label: trimmed };
}

export function extractCrsQuotes(match: FootballMatch): CrsQuote[] {
  const pool = match.foPools?.find((p) => p.oddsType === "CRS");
  const line = mainPoolLine(pool);
  if (!line) return [];

  const out: CrsQuote[] = [];
  for (const c of line.combinations) {
    const odds = Number(c.currentOdds);
    if (!Number.isFinite(odds) || odds <= 0) continue;
    if (c.status && c.status !== "AVAILABLE" && c.status !== "OFFER") continue;
    const parsed = parseCrsScoreStr(c.str);
    const name = c.selections?.[0]?.name_ch ?? parsed.label;
    out.push({
      scoreKey: c.str,
      label: name || parsed.label,
      home: parsed.home,
      away: parsed.away,
      odds,
    });
  }
  return out;
}

export function crsKey(home: number, away: number): string {
  const hh = String(home).padStart(2, "0");
  const aa = String(away).padStart(2, "0");
  return `${hh}:${aa}`;
}
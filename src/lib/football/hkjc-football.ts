import { FootballAPI, type FootballMatch } from "@gikndue/hkjc-api";
import type { FootballMatchRow } from "@/types/football";
import { hadOdds, hilOdds, mainPoolLine } from "./pools";

const LIST_ODDS_TYPES = ["HAD", "HHA", "HIL"] as const;
export const ANALYZE_ODDS_TYPES = [
  "HAD",
  "HHA",
  "HIL",
  "TTG",
  "CRS",
] as const;

function comboOddsStr(line: ReturnType<typeof mainPoolLine>, key: "H" | "D" | "A") {
  if (!line) return null;
  const raw = line.combinations.find((c) => c.str === key)?.currentOdds;
  return raw ?? null;
}

function formatScore(match: FootballMatch): string | null {
  const r = match.runningResult;
  if (!r || (r.homeScore == null && r.awayScore == null)) return null;
  return `${r.homeScore ?? 0} : ${r.awayScore ?? 0}`;
}

function normalizeDate(raw: string): string {
  return raw.split("+")[0]?.slice(0, 10) ?? raw;
}

/** 香港時間、24 小時制（避免 00:00 變成「上午12:00」導致排序錯位） */
function normalizeKickOff(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("T")) {
    try {
      const d = new Date(trimmed);
      const parts = new Intl.DateTimeFormat("zh-HK", {
        timeZone: "Asia/Hong_Kong",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(d);
      const pick = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((p) => p.type === type)?.value ?? "";
      return `${pick("month")}/${pick("day")} ${pick("hour")}:${pick("minute")}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function kickOffSortKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes("T")) {
    const t = Date.parse(trimmed);
    if (!Number.isNaN(t)) return String(t).padStart(15, "0");
  }
  return trimmed;
}

export function mapFootballMatchToRow(match: FootballMatch): FootballMatchRow {
  const hadPool = match.foPools?.find((p) => p.oddsType === "HAD");
  const hhaPool = match.foPools?.find((p) => p.oddsType === "HHA");
  const hilPool = match.foPools?.find((p) => p.oddsType === "HIL");

  const hadLine = mainPoolLine(hadPool);
  const hhaLine = mainPoolLine(hhaPool);
  const hilLine = mainPoolLine(hilPool);
  const hilNums = hilOdds(hilLine);

  const poolUpdatedAt =
    hadPool?.updateAt ?? hhaPool?.updateAt ?? hilPool?.updateAt ?? null;

  return {
    id: match.id,
    frontEndId: match.frontEndId,
    matchDate: normalizeDate(match.matchDate),
    kickOffTime: normalizeKickOff(match.kickOffTime),
    status: match.status,
    tournament: match.tournament?.name_ch || match.tournament?.name_en || "",
    homeTeam: match.homeTeam?.name_ch || match.homeTeam?.name_en || "",
    awayTeam: match.awayTeam?.name_ch || match.awayTeam?.name_en || "",
    score: formatScore(match),
    hadHome: comboOddsStr(hadLine, "H"),
    hadDraw: comboOddsStr(hadLine, "D"),
    hadAway: comboOddsStr(hadLine, "A"),
    hhaCondition: hhaLine?.condition ?? null,
    hhaHome: comboOddsStr(hhaLine, "H"),
    hhaDraw: comboOddsStr(hhaLine, "D"),
    hhaAway: comboOddsStr(hhaLine, "A"),
    hilCondition: hilLine?.condition ?? null,
    hilOver: hilNums ? String(hilNums.over) : null,
    hilUnder: hilNums ? String(hilNums.under) : null,
    poolUpdatedAt,
  };
}

export async function fetchHkjcFootballMatch(
  matchId: string,
): Promise<FootballMatch | null> {
  const api = new FootballAPI();
  return api.getFootballMatchDetails(matchId, [...ANALYZE_ODDS_TYPES]);
}

const HKJC_FB_TIMEOUT_MS = 22_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label}（逾時 ${Math.round(ms / 1000)} 秒）`));
    }, ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function fetchHkjcFootballMatchEntities(options?: {
  startDate?: string;
  endDate?: string;
  featuredOnly?: boolean;
}): Promise<FootballMatch[]> {
  const api = new FootballAPI();
  return withTimeout(
    api.getAllFootballMatches({
      oddsTypes: [...LIST_ODDS_TYPES],
      featuredMatchesOnly: options?.featuredOnly === true,
      startDate: options?.startDate ?? null,
      endDate: options?.endDate ?? null,
    }),
    HKJC_FB_TIMEOUT_MS,
    "馬會足球 API",
  );
}

export async function fetchHkjcFootballMatches(options?: {
  startDate?: string;
  endDate?: string;
  featuredOnly?: boolean;
}): Promise<FootballMatchRow[]> {
  const matches = await fetchHkjcFootballMatchEntities(options);

  return [...matches]
    .sort((a, b) => {
      const da = `${a.matchDate}|${kickOffSortKey(a.kickOffTime)}`;
      const db = `${b.matchDate}|${kickOffSortKey(b.kickOffTime)}`;
      return da.localeCompare(db);
    })
    .map(mapFootballMatchToRow);
}
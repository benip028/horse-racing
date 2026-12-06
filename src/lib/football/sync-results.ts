import type { FootballMatchRow } from "@/types/football";
import { rowToResult } from "./fundamentals";
import { upsertFootballMatchResults } from "./repository";

/** 從馬會賽程列表抽出已完賽場次並寫入 Supabase */
export async function syncFootballResultsFromMatchRows(
  rows: FootballMatchRow[],
): Promise<number> {
  const results = rows
    .map((r) =>
      rowToResult(
        r.id,
        r.matchDate,
        r.tournament,
        r.homeTeam,
        r.awayTeam,
        r.score,
        r.status,
      ),
    )
    .filter((x): x is NonNullable<typeof x> => x != null);

  if (results.length === 0) return 0;
  return upsertFootballMatchResults(results);
}
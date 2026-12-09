import { fetchRaceUnified } from "@/lib/collectors/hkjc/fetch-race";
import { isRaceCompleted } from "@/lib/collectors/hkjc/racecard-canonical";
import { venueNameToCode } from "@/lib/collectors/hkjc/graphql";
import { createServerClient } from "@/lib/supabase/server";
import { saveRaceToDatabase } from "@/lib/racing/repository";

export interface RaceResultEntry {
  horseNo: number;
  horseName: string;
  placing: number | null;
  draw: number | null;
  winOdds: number | null;
}

export interface RaceResultsView {
  raceId: string;
  raceDate: string;
  venue: string;
  raceNo: number;
  status: string;
  hasResults: boolean;
  topFour: RaceResultEntry[];
  entries: RaceResultEntry[];
  dividends: Array<{
    pool: string;
    winningCombination: string | null;
    dividend: number | null;
  }>;
  highlights: {
    tierce: string | null;
    quartet: string | null;
    first4: string | null;
  };
}

function firstRelation<T>(rel: T | T[] | null): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

function findDividend(
  rows: Array<{ pool: string; winningCombination: string | null }>,
  pattern: RegExp,
): string | null {
  const row = rows.find((d) => pattern.test(d.pool.toUpperCase()));
  return row?.winningCombination ?? null;
}

export async function loadRaceResultsView(
  raceId: string,
): Promise<RaceResultsView | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no, status")
    .eq("id", raceId)
    .maybeSingle();

  if (!race) return null;

  const { data: rawEntries } = await supabase
    .from("race_entries")
    .select(
      "horse_no, draw, win_odds, finish_placing, horses(name)",
    )
    .eq("race_id", raceId)
    .order("finish_placing", { ascending: true, nullsFirst: false })
    .order("horse_no", { ascending: true });

  const entries: RaceResultEntry[] = (rawEntries ?? []).map((e) => {
    const horse = firstRelation(
      e.horses as { name: string } | { name: string }[] | null,
    );
    return {
      horseNo: e.horse_no,
      horseName: horse?.name ?? "",
      placing:
        e.finish_placing != null && e.finish_placing > 0
          ? e.finish_placing
          : null,
      draw: e.draw,
      winOdds: e.win_odds != null ? Number(e.win_odds) : null,
    };
  });

  const { data: divRows } = await supabase
    .from("dividends")
    .select("pool, winning_combination, dividend")
    .eq("race_id", raceId);

  const dividends = (divRows ?? []).map((d) => ({
    pool: d.pool,
    winningCombination: d.winning_combination,
    dividend: d.dividend != null ? Number(d.dividend) : null,
  }));

  const hasResults = entries.some((e) => e.placing != null && e.placing > 0);
  const ranked = entries
    .filter((e) => e.placing != null && e.placing > 0)
    .sort((a, b) => (a.placing ?? 99) - (b.placing ?? 99));
  const topFour = ranked.filter((e) => (e.placing ?? 99) <= 4);

  const divForFind = dividends.map((d) => ({
    pool: d.pool,
    winningCombination: d.winningCombination,
  }));

  return {
    raceId: race.id,
    raceDate: race.race_date,
    venue: race.venue,
    raceNo: race.race_no,
    status: race.status ?? "unknown",
    hasResults,
    topFour,
    entries: hasResults ? ranked : entries,
    dividends,
    highlights: {
      tierce: findDividend(divForFind, /TIERCE|三重彩/),
      quartet: findDividend(divForFind, /QUARTET|四連環/),
      first4: findDividend(divForFind, /FIRST\s*4|四寶/),
    },
  };
}

export interface SyncRaceResultsOutcome {
  racesProcessed: number;
  racesWithResults: number;
  message: string;
  errors: string[];
  view: RaceResultsView | null;
}

/** 從馬會賽果頁寫入單場；可選同步同賽馬日全部場次 */
export async function syncRaceResultsFromHkjc(
  raceId: string,
  scope: "race" | "meeting" = "race",
): Promise<SyncRaceResultsOutcome> {
  const supabase = createServerClient();
  const errors: string[] = [];
  if (!supabase) {
    return {
      racesProcessed: 0,
      racesWithResults: 0,
      message: "未設定 Supabase",
      errors: ["未設定 Supabase"],
      view: null,
    };
  }

  const { data: race } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no, market")
    .eq("id", raceId)
    .maybeSingle();

  if (!race) {
    return {
      racesProcessed: 0,
      racesWithResults: 0,
      message: "找不到賽事",
      errors: ["找不到賽事"],
      view: null,
    };
  }

  if (race.market !== "HK") {
    return {
      racesProcessed: 0,
      racesWithResults: 0,
      message: "目前僅支援香港賽事賽果同步",
      errors: ["不支援的 market"],
      view: null,
    };
  }

  const hkjcDate = race.race_date.replace(/-/g, "/");
  const venue = venueNameToCode(race.venue);
  const raceNos =
    scope === "meeting"
      ? Array.from({ length: 12 }, (_, i) => i + 1)
      : [race.race_no];

  let racesProcessed = 0;
  let racesWithResults = 0;

  for (const raceNo of raceNos) {
    try {
      const canonical = await fetchRaceUnified(hkjcDate, venue, raceNo);
      if (!canonical) {
        if (scope === "race" && raceNo === race.race_no) {
          errors.push(`馬會尚無 R${raceNo} 賽果`);
        }
        continue;
      }
      if (!isRaceCompleted(canonical)) {
        if (scope === "race") {
          errors.push("馬會賽果頁尚未公布名次（可能未跑完）");
        }
        continue;
      }
      await saveRaceToDatabase(canonical);
      racesProcessed++;
      racesWithResults++;
    } catch (e) {
      errors.push(
        `R${raceNo}: ${e instanceof Error ? e.message : "同步失敗"}`,
      );
    }
  }

  const view = await loadRaceResultsView(raceId);

  let message: string;
  if (racesWithResults === 0) {
    message =
      scope === "meeting"
        ? "本賽馬日尚無可寫入的完賽場次"
        : "未取得賽果，請確認場次已完賽";
  } else if (scope === "meeting") {
    message = `已更新本賽馬日 ${racesWithResults} 場賽果`;
  } else {
    message = `已更新第 ${race.race_no} 場賽果`;
  }

  return {
    racesProcessed,
    racesWithResults,
    message,
    errors,
    view,
  };
}
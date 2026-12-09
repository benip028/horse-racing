import { createServerClient } from "@/lib/supabase/server";
import { analyzeFromDatabaseRace } from "./analyze-race";

export interface FundDecoyAggregateStats {
  racesSampled: number;
  racesWithSnapshots: number;
  highFlagged: number;
  highTop4Hit: number;
  highTop4Rate: number | null;
  watchFlagged: number;
  watchTop4Hit: number;
  clusterHorseFlags: number;
  clusterTop4Hit: number;
  clusterTop4Rate: number | null;
  sampleHighMisses: Array<{
    raceDate: string;
    venue: string;
    raceNo: number;
    horseNo: number;
    actualTop4: number[];
  }>;
}

export async function computeFundDecoyAggregateStats(
  limit = 40,
): Promise<FundDecoyAggregateStats> {
  const supabase = createServerClient();
  const empty: FundDecoyAggregateStats = {
    racesSampled: 0,
    racesWithSnapshots: 0,
    highFlagged: 0,
    highTop4Hit: 0,
    highTop4Rate: null,
    watchFlagged: 0,
    watchTop4Hit: 0,
    clusterHorseFlags: 0,
    clusterTop4Hit: 0,
    clusterTop4Rate: null,
    sampleHighMisses: [],
  };
  if (!supabase) return empty;

  const { data: races } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no")
    .eq("market", "HK")
    .order("race_date", { ascending: false })
    .order("race_no", { ascending: false })
    .limit(limit * 2);

  if (!races?.length) return empty;

  let racesSampled = 0;
  let racesWithSnapshots = 0;
  let highFlagged = 0;
  let highTop4Hit = 0;
  let watchFlagged = 0;
  let watchTop4Hit = 0;
  let clusterHorseFlags = 0;
  let clusterTop4Hit = 0;
  const sampleHighMisses: FundDecoyAggregateStats["sampleHighMisses"] = [];

  for (const race of races) {
    if (racesSampled >= limit) break;

    const { count } = await supabase
      .from("race_entries")
      .select("id", { count: "exact", head: true })
      .eq("race_id", race.id)
      .not("finish_placing", "is", null);
    if (!count) continue;

    const { data: entries } = await supabase
      .from("race_entries")
      .select("horse_no, finish_placing")
      .eq("race_id", race.id)
      .not("finish_placing", "is", null);
    if (!entries?.length) continue;

    const actualTop4 = entries
      .filter((e) => (e.finish_placing as number) <= 4)
      .sort(
        (a, b) => (a.finish_placing as number) - (b.finish_placing as number),
      )
      .map((e) => e.horse_no);

    racesSampled++;

    const { count: snapCount } = await supabase
      .from("odds_snapshots")
      .select("id", { count: "exact", head: true })
      .eq("race_id", race.id);
    if ((snapCount ?? 0) < 2) continue;

    racesWithSnapshots++;

    const analysis = await analyzeFromDatabaseRace(race.id, null, {
      refreshOdds: false,
    });
    if (!analysis) continue;

    const cluster = analysis.lateSteamCluster?.clusterHorseNos ?? [];
    for (const no of cluster) {
      clusterHorseFlags++;
      if (actualTop4.includes(no)) clusterTop4Hit++;
    }

    for (const h of analysis.horseScores) {
      if (!h.fundDecoy || h.fundDecoy.level === "none") continue;
      const inTop4 = actualTop4.includes(h.horseNo);
      if (h.fundDecoy.level === "high") {
        highFlagged++;
        if (inTop4) highTop4Hit++;
        else if (sampleHighMisses.length < 8) {
          sampleHighMisses.push({
            raceDate: race.race_date,
            venue: race.venue,
            raceNo: race.race_no,
            horseNo: h.horseNo,
            actualTop4,
          });
        }
      } else if (h.fundDecoy.level === "watch") {
        watchFlagged++;
        if (inTop4) watchTop4Hit++;
      }
    }
  }

  return {
    racesSampled,
    racesWithSnapshots,
    highFlagged,
    highTop4Hit,
    highTop4Rate:
      highFlagged > 0 ? Math.round((highTop4Hit / highFlagged) * 100) : null,
    watchFlagged,
    watchTop4Hit,
    clusterHorseFlags,
    clusterTop4Hit,
    clusterTop4Rate:
      clusterHorseFlags > 0
        ? Math.round((clusterTop4Hit / clusterHorseFlags) * 100)
        : null,
    sampleHighMisses,
  };
}
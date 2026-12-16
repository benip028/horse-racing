import { fetchRacecard } from "@/lib/collectors/hkjc/racecard";
import { fetchRaceUnified } from "@/lib/collectors/hkjc/fetch-race";
import { venueNameToCode } from "@/lib/collectors/hkjc/graphql";
import { raceEntriesNeedRepair } from "@/lib/racing/entry-quality";
import { saveRaceToDatabase } from "@/lib/racing/repository";
import { raceCardToCanonical } from "@/lib/collectors/hkjc/racecard-canonical";
import { fetchWinOddsMap } from "@/lib/collectors/hkjc/racecard";
import { createServerClient } from "@/lib/supabase/server";

export async function refreshUpcomingRaceFromRacecard(
  raceId: string,
): Promise<number | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("id, race_date, venue, race_no, status, distance_m")
    .eq("id", raceId)
    .single();

  if (!race) return null;

  const { data: entries } = await supabase
    .from("race_entries")
    .select(
      "horse_no, finish_placing, draw, horses(name), jockeys(name)",
    )
    .eq("race_id", raceId);

  const entryList = entries ?? [];
  const needsRacecardRepair = raceEntriesNeedRepair(entryList);

  if (race.status === "completed" && !needsRacecardRepair) {
    return entryList.length;
  }

  const hasResults = entryList.some(
    (e) => e.finish_placing != null && e.finish_placing > 0,
  );
  if (hasResults && !needsRacecardRepair) return entryList.length;

  const hkjcDate = race.race_date.replace(/-/g, "/");
  const venue = venueNameToCode(race.venue);

  if (needsRacecardRepair) {
    const card = await fetchRacecard({
      raceDate: hkjcDate,
      venue,
      raceNo: race.race_no,
    });
    if (card?.entries.length) {
      const placingByNo = new Map(
        entryList.map((e) => [e.horse_no, e.finish_placing]),
      );
      const odds = await fetchWinOddsMap({
        raceDate: hkjcDate,
        venue,
        raceNo: race.race_no,
      });
      let canonical = raceCardToCanonical(card, odds, venue);
      canonical = {
        ...canonical,
        entries: canonical.entries.map((e) => {
          const p = placingByNo.get(e.horseNo);
          return p != null && p > 0 ? { ...e, placing: p } : e;
        }),
      };
      await saveRaceToDatabase(canonical);
      return canonical.entries.length;
    }
  }

  const canonical = await fetchRaceUnified(hkjcDate, venue, race.race_no);

  if (!canonical) return entries?.length ?? 0;

  await saveRaceToDatabase(canonical);
  return canonical.entries.length;
}

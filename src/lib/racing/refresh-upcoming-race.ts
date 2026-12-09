import { fetchRaceUnified } from "@/lib/collectors/hkjc/fetch-race";
import { venueNameToCode } from "@/lib/collectors/hkjc/graphql";
import { saveRaceToDatabase } from "@/lib/racing/repository";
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
    .select("finish_placing, draw")
    .eq("race_id", raceId);

  const entryList = entries ?? [];
  const needsRacecardRepair =
    entryList.length > 0 &&
    entryList.every((e) => !e.draw || e.draw === 0);

  if (race.status === "completed" && !needsRacecardRepair) {
    return entryList.length;
  }

  const hasResults = entryList.some(
    (e) => e.finish_placing != null && e.finish_placing > 0,
  );
  if (hasResults && !needsRacecardRepair) return entryList.length;

  const hkjcDate = race.race_date.replace(/-/g, "/");
  const venue = venueNameToCode(race.venue);
  const canonical = await fetchRaceUnified(hkjcDate, venue, race.race_no);

  if (!canonical) return entries?.length ?? 0;

  await saveRaceToDatabase(canonical);
  return canonical.entries.length;
}

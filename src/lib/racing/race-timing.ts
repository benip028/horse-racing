import { createServerClient } from "@/lib/supabase/server";
import { fetchGraphqlRace, venueNameToCode } from "@/lib/collectors/hkjc/graphql";

function parsePostTime(raw: string, raceDateIso: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes("T") || /^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }

  const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!timeMatch) return null;

  const datePart = raceDateIso.slice(0, 10);
  const hh = timeMatch[1].padStart(2, "0");
  const mm = timeMatch[2];
  const ss = timeMatch[3] ?? "00";
  const ms = Date.parse(`${datePart}T${hh}:${mm}:${ss}+08:00`);
  return Number.isFinite(ms) ? ms : null;
}

export async function fetchRacePostTimeMs(
  raceId: string,
): Promise<number | null> {
  const supabase = createServerClient();
  if (!supabase) return null;

  const { data: race } = await supabase
    .from("races")
    .select("race_date, venue, race_no")
    .eq("id", raceId)
    .single();

  if (!race) return null;

  const isoDate = String(race.race_date).slice(0, 10);
  const venueCode = venueNameToCode(race.venue);

  try {
    const gql = await fetchGraphqlRace(isoDate, venueCode, race.race_no);
    const postTime = gql?.race.postTime;
    if (!postTime) return null;
    return parsePostTime(postTime, isoDate);
  } catch {
    return null;
  }
}

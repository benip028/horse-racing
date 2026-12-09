import { fetchActiveMeetings } from "../src/lib/collectors/hkjc/graphql";
import { buildHkjcUrl, fetchHkjcHtml, hasRaceData } from "../src/lib/collectors/hkjc/parser";
import { getHkTodayIso } from "../src/lib/collectors/hkjc/index";

async function main() {
  const today = getHkTodayIso();
  console.log("HK today", today);

  try {
    const active = await fetchActiveMeetings();
    console.log("GraphQL activeMeetings:", active);
  } catch (e) {
    console.log("GraphQL error", e);
  }

  for (const d of ["2026/12/02", "2026/12/06", "2026/12/07"]) {
    for (const venue of ["ST", "HV"] as const) {
      const url = buildHkjcUrl({ raceDate: d, venue, raceNo: 1 });
      const html = await fetchHkjcHtml(url);
      console.log(d, venue, "hasRace", hasRaceData(html));
    }
  }
}

main().catch(console.error);
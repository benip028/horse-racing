import {
  buildHkjcUrl,
  fetchHkjcHtml,
  isNoRaceInfo,
  parseHkjcRacePage,
} from "../src/lib/collectors/hkjc/parser";
import { isRaceCompleted } from "../src/lib/collectors/hkjc/racecard-canonical";

async function main() {
  const params = { raceDate: "2026/07/08", venue: "HV" as const, raceNo: 1 };
  for (const lang of ["zh", "en"] as const) {
    const html = await fetchHkjcHtml(buildHkjcUrl({ ...params, lang }));
    const race = parseHkjcRacePage(html, params);
    console.log(
      lang,
      "completed",
      race ? isRaceCompleted(race) : false,
      "count",
      race?.entries.length,
      race?.entries.slice(0, 3).map((e) => [e.horseNo, e.placing, e.horse.name]),
    );
  }
}

main().catch(console.error);

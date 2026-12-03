import {
  buildHkjcUrl,
  fetchHkjcHtml,
  isNoRaceInfo,
  parseHkjcRacePage,
} from "../src/lib/collectors/hkjc/parser";
import { isRaceCompleted } from "../src/lib/collectors/hkjc/racecard-canonical";

async function main() {
  const params = { raceDate: "2026/07/08", venue: "HV" as const, raceNo: 5 };
  for (const lang of ["zh", "en"] as const) {
    const html = await fetchHkjcHtml(buildHkjcUrl({ ...params, lang }));
    const race = parseHkjcRacePage(html, params);
    console.log(
      lang,
      "noInfo",
      isNoRaceInfo(html),
      "entries",
      race?.entries.length,
      "completed",
      race ? isRaceCompleted(race) : false,
    );
    race?.entries.slice(0, 4).forEach((e) =>
      console.log(" ", e.horseNo, e.horse.name, e.placing, e.winOdds),
    );
  }
}

main().catch(console.error);

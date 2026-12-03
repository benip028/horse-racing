import { fetchRacecardFromGraphql } from "../src/lib/collectors/hkjc/graphql-racecard";
import { fetchHkjcHtml, buildHkjcUrl, parseHkjcRacePage } from "../src/lib/collectors/hkjc/parser";
import { buildRacecardUrl, parseRacecardPage } from "../src/lib/collectors/hkjc/racecard";
import { isRaceCompleted } from "../src/lib/collectors/hkjc/racecard-canonical";

async function main() {
  const params = { raceDate: "2026/07/08", venue: "HV" as const, raceNo: 12 };
  console.log("gql", (await fetchRacecardFromGraphql(params))?.entries.length);

  for (const lang of ["zh", "en"] as const) {
    const html = await fetchHkjcHtml(buildRacecardUrl({ ...params, lang }));
    const card = parseRacecardPage(html, params);
    console.log("html", lang, card?.entries.length);
  }

  const html = await fetchHkjcHtml(buildHkjcUrl(params));
  const results = parseHkjcRacePage(html, params);
  console.log("results", results?.entries.length, "completed", results ? isRaceCompleted(results) : null);
}

main().catch(console.error);

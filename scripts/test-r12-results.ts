import { buildHkjcUrl, fetchHkjcHtml, parseHkjcRacePage } from "../src/lib/collectors/hkjc/parser";

async function main() {
  const params = { raceDate: "2026/07/08", venue: "HV" as const, raceNo: 12 };
  const html = await fetchHkjcHtml(buildHkjcUrl(params));
  console.log("no info", html.includes("No information"));
  const race = parseHkjcRacePage(html, params);
  console.log("parsed", race?.entries.length, race?.entries[0]?.horse.name);
}

main().catch(console.error);

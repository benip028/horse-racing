import * as cheerio from "cheerio";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

async function testResults(lang: "chinese" | "English", date: string, venue: string, raceNo: number) {
  const url = `https://racing.hkjc.com/racing/information/${lang}/Racing/LocalResults.aspx?RaceDate=${date}&Racecourse=${venue}&RaceNo=${raceNo}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  const html = await res.text();
  const $ = cheerio.load(html);
  let count = 0;
  $("table").each((_, table) => {
    const header = $(table).find("tr").first().text().replace(/\s+/g, " ");
    const isEn = header.includes("Pla.") && header.includes("Horse");
    const isZh = header.includes("名次") && header.includes("馬名");
    if (!isEn && !isZh) return;
    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((i, c) => $(c).text().replace(/\s+/g, " ").trim())
          .get();
        if (cells.length < 8) return;
        const horseNo = Number(cells[1] ?? cells[0]);
        const horseCell = cells[2];
        if (Number.isFinite(horseNo) && horseNo > 0) {
          count++;
          if (count <= 2) console.log(lang, date, "R" + raceNo, horseNo, horseCell);
        }
      });
  });
  console.log(lang, date, "R" + raceNo, "total", count);
}

async function main() {
  await testResults("chinese", "2026/07/01", "ST", 1);
  await testResults("English", "2026/07/01", "ST", 1);
  const { fetchGraphqlMeeting } = await import("../src/lib/collectors/hkjc/graphql");
  const m = await fetchGraphqlMeeting("2026-07-01", "ST");
  console.log("gql", m?.totalNumberOfRace, m?.races?.[0]?.runners?.[0]?.name_ch);
}

main().catch(console.error);

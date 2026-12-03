import * as cheerio from "cheerio";

async function testEn() {
  const url =
    "https://racing.hkjc.com/racing/information/English/Racing/RaceCard.aspx?RaceDate=2026/07/08&Racecourse=ST&RaceNo=5";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const html = await res.text();
  const $ = cheerio.load(html);
  let count = 0;
  $("table").each((_, table) => {
    const header = $(table).find("tr").first().text();
    if (!header.includes("Horse No.") || !header.includes("Last 6 Runs")) return;
    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((i, cell) => $(cell).text().replace(/\s+/g, " ").trim())
          .get();
        if (cells.length < 12) {
          console.log("SKIP EN len", cells.length, cells[0], cells.slice(0, 5));
          return;
        }
        const horseNo = Number(cells[0]);
        if (Number.isFinite(horseNo)) {
          count++;
          console.log("EN", horseNo, cells.length, cells[3]);
        }
      });
  });
  console.log("EN total", count);
}

async function testZh() {
  const url =
    "https://racing.hkjc.com/racing/information/chinese/Racing/RaceCard.aspx?RaceDate=2026/07/08&Racecourse=ST&RaceNo=5";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const html = await res.text();
  const $ = cheerio.load(html);
  let count = 0;
  $("table").each((_, table) => {
    const header = $(table).find("tr").first().text();
    if (!header.includes("馬") && !header.includes("近")) return;
    $(table)
      .find("tr")
      .slice(1)
      .each((__, row) => {
        const cells = $(row)
          .find("td")
          .map((i, cell) => $(cell).text().replace(/\s+/g, " ").trim())
          .get();
        if (cells.length === 0) return;
        const horseNo = Number(cells[0]);
        if (Number.isFinite(horseNo) && horseNo > 0 && horseNo <= 14) {
          count++;
          console.log("ZH", horseNo, cells.length, cells.slice(1, 6));
        }
      });
  });
  console.log("ZH total", count);
}

await testEn();
await testZh();

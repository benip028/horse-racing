import * as cheerio from "cheerio";
import { writeFileSync } from "fs";

const urls = [
  "https://racing.hkjc.com/racing/information/English/Racing/RaceCard.aspx?RaceDate=2026/07/08&Racecourse=ST&RaceNo=5",
  "https://racing.hkjc.com/racing/information/chinese/Racing/RaceCard.aspx?RaceDate=2026/07/08&Racecourse=ST&RaceNo=5",
  "https://racing.hkjc.com/racing/information/English/Racing/LocalResults.aspx?RaceDate=2026/07/08&Racecourse=ST&RaceNo=5",
];

for (const url of urls) {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "zh-HK,zh;q=0.9,en;q=0.8",
    },
  });
  const html = await res.text();
  const name = url.includes("chinese") ? "zh" : url.includes("LocalResults") ? "results" : "en";
  writeFileSync(`scripts/sample-${name}.html`, html);
  const $ = cheerio.load(html);
  console.log(name, "status", res.status, "len", html.length);
  console.log(name, "title", $("title").text());
  console.log(name, "tables", $("table").length);
  $("table").each((i, table) => {
    const header = $(table).find("tr").first().text().replace(/\s+/g, " ").trim().slice(0, 120);
    if (header.length > 5) console.log(name, "table", i, header);
  });
}

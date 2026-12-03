import {
  buildHkjcUrl,
  fetchHkjcHtml,
  parseAvailableDates,
} from "../src/lib/collectors/hkjc/parser";

async function main() {
  const html = await fetchHkjcHtml(
    buildHkjcUrl({ raceDate: "2025/01/01", venue: "ST", raceNo: 1 }),
  );
  const d90 = parseAvailableDates(html, 90);
  const after = d90.filter((d) => d.replace(/\//g, "-") > "2026-10-11");
  process.stdout.write(`total in 90d: ${d90.length}\n`);
  process.stdout.write(`after 10-11: ${after.join(", ")}\n`);
  process.stdout.write(`newest 20: ${d90.slice(0, 20).join(", ")}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { fetchWinOddsMap } from "../src/lib/collectors/hkjc/racecard";

function loadEnv() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv();

async function main() {
  const odds = await fetchWinOddsMap({
    raceDate: "2026/07/08",
    venue: "HV",
    raceNo: 5,
  });
  console.log("live odds count", odds.size);
  for (const [no, o] of [...odds.entries()].sort((a, b) => a[0] - b[0])) {
    console.log("#" + no, o);
  }
}

main().catch(console.error);

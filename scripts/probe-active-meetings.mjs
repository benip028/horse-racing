import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(
  join(dir, "../src/lib/collectors/hkjc/graphql.ts"),
  "utf8",
);
const m = src.match(/const RACE_MEETINGS_QUERY = `([\s\S]*?)`;/);
if (!m) {
  console.error("query not found");
  process.exit(1);
}

const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query: m[1], variables: {} }),
});
const json = await res.json();
if (json.errors) console.log("errors", json.errors);
console.log(
  "activeMeetings",
  JSON.stringify(json.data?.activeMeetings ?? json.data?.raceMeetings, null, 2),
);
const hkToday = new Date().toLocaleDateString("en-CA", {
  timeZone: "Asia/Hong_Kong",
});
console.log("HK today", hkToday);
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const dir = dirname(fileURLToPath(import.meta.url));
const q = readFileSync(join(dir, "../src/lib/collectors/hkjc/graphql.ts"), "utf8");
const start = q.indexOf("const RACE_MEETINGS_QUERY = `") + 28;
const end = q.indexOf("`;\n\nexport interface GraphqlRunner");
const query = q.slice(start, end);

async function req(origin, vars) {
  const r = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      Referer: origin + "/",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({ query, variables: vars }),
  });
  const text = await r.text();
  if (text.startsWith("<")) {
    console.log(origin, vars, "HTML", r.status);
    return;
  }
  const j = JSON.parse(text);
  if (j.errors?.length) {
    console.log(origin, vars, j.errors[0].message);
    return;
  }
  if (!vars.date) {
    console.log(origin, "active", j.data?.activeMeetings?.map((m) => `${m.date} ${m.venueCode}`));
    return;
  }
  const m = j.data?.raceMeetings?.[0];
  console.log(origin, vars.venueCode, m?.totalNumberOfRace, m?.country?.namech);
}

await req("https://bet.hkjc.com", {});
await req("https://bet.hkjc.com", { date: "2026-12-06", venueCode: "S1" });
await req("https://racing.hkjc.com", { date: "2026-12-06", venueCode: "S1" });
await req("https://racing.hkjc.com", { date: "2026-12-06", venueCode: "ST" });
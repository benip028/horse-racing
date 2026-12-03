import { readFileSync } from "fs";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { horseQuery } = require("@gikndue/hkjc-api/dist/query/horseRacingQuery.js");

async function run(vars, label) {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: horseQuery, variables: vars }),
  });
  const json = await res.json();
  if (json.errors) {
    console.log(label, "errors", json.errors);
    return;
  }
  console.log(
    label,
    "active",
    json.data?.activeMeetings?.map((m) => `${m.date} ${m.venueCode}`),
  );
  const rm = json.data?.raceMeetings?.[0];
  console.log(
    label,
    "meeting",
    rm ? `${rm.date} ${rm.venueCode} ${rm.totalNumberOfRace}R` : "null",
  );
  if (rm?.races?.[4]) {
    const r5 = rm.races.find((r) => Number(r.no) === 5);
    console.log(
      label,
      "R5",
      r5?.runners?.filter((x) => x.status === "Declared").length,
    );
  }
}

await run({}, "no vars");
await run({ date: "2026-07-08", venueCode: "HV" }, "HV vars");
await run({ date: "2026-07-08", venueCode: "ST" }, "ST vars");

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const dir = dirname(fileURLToPath(import.meta.url));
const q = readFileSync(
  join(dir, "../src/lib/collectors/hkjc/graphql.ts"),
  "utf8",
);
const start = q.indexOf("const RACE_MEETINGS_QUERY = `") + 28;
const end = q.indexOf("`;\n\nexport interface GraphqlRunner");
const query = q.slice(start, end);

async function req(vars) {
  const r = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://racing.hkjc.com",
      Referer: "https://racing.hkjc.com/",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({ query, variables: vars }),
  });
  const j = await r.json();
  if (j.errors?.length) {
    console.log("ERR", vars, j.errors[0].message);
    return null;
  }
  return j.data;
}

const active = await req({});
console.log(
  "active:",
  active?.activeMeetings?.map((m) => `${m.date} ${m.venueCode}`),
);

for (const code of ["ST", "S1"]) {
  const data = await req({ date: "2026-12-06", venueCode: code });
  const m = data?.raceMeetings?.[0];
  if (m) {
    console.log(
      code,
      m.country?.namech,
      m.totalNumberOfRace,
      m.races?.[0]?.raceName_ch,
    );
  } else {
    console.log(code, "no meeting");
  }
}
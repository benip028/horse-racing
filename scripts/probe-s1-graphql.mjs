const GRAPHQL_URL = "https://info.cld.hkjc.com/graphql/base/";
const RACE_MEETINGS_QUERY = `
fragment raceFragment on Race {
  no
  raceName_ch
  distance
  go_ch
  raceTrack { description_ch description_en }
  raceClass_ch
  runners {
    no
    status
    name_ch
    winOdds
    jockey { name_ch }
    trainer { name_ch }
    barrierDrawNumber
    handicapWeight
    horse { code }
  }
}
query raceMeetings($date: String, $venueCode: String) {
  activeMeetings: raceMeetings {
    venueCode
    date
    status
  }
  raceMeetings(date: $date, venueCode: $venueCode) {
    venueCode
    date
    totalNumberOfRace
    country { namech code }
    races { ...raceFragment }
  }
}`;

async function run(vars) {
  const r = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: RACE_MEETINGS_QUERY, variables: vars }),
  });
  const j = await r.json();
  if (j.errors?.length) {
    console.log("ERR", vars, j.errors.map((e) => e.message).join("; "));
    return;
  }
  if (!vars.date) {
    console.log("activeMeetings:", JSON.stringify(j.data?.activeMeetings, null, 2));
    return;
  }
  const m = j.data?.raceMeetings?.[0];
  if (!m) {
    console.log("no meeting", vars);
    return;
  }
  console.log(
    "meeting",
    m.venueCode,
    m.date,
    m.country?.namech,
    "races",
    m.totalNumberOfRace,
  );
  const r1 = m.races?.[0];
  if (r1) {
    const runners = (r1.runners || []).filter((x) => x.status === "Declared");
    console.log("R1", r1.raceName_ch, r1.distance, r1.go_ch, r1.raceTrack?.description_ch);
    console.log("runners", runners.length, runners.slice(0, 3).map((x) => `${x.no} ${x.name_ch} ${x.winOdds}`));
  }
}

await run({});
await run({ date: "2026-12-06", venueCode: "S1" });
await run({ date: "2026-12-06", venueCode: "ST" });
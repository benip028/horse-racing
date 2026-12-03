const q = `query($date: String, $venueCode: String) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    venueCode
    date
    totalNumberOfRace
    races { no runners { status name_ch name_en no } }
  }
  activeMeetings { venueCode date status }
}`;

for (const venue of ["HV", "ST"]) {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: q,
      variables: { date: "2026-07-08", venueCode: venue },
    }),
  });
  const json = await res.json();
  const m = json.data?.raceMeetings?.[0];
  console.log(venue, m ? `${m.totalNumberOfRace} races` : "null");
  if (m?.races?.[4]) {
    const r5 = m.races.find((r) => Number(r.no) === 5);
    const declared = r5?.runners?.filter((x) => x.status === "Declared") ?? [];
    console.log(" R5 declared", declared.length, declared.map((x) => x.name_ch).join(", "));
  }
}

const active = await fetch("https://info.cld.hkjc.com/graphql/base/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query: q, variables: {} }),
});
const aj = await active.json();
console.log("active", aj.data?.activeMeetings);

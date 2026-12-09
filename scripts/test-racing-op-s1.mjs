const OVERSEAS_RACING_QUERY = `
query racing($date: String, $venueCode: String) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    venueCode
    date
    country { namech code }
    totalNumberOfRace
    races {
      no
      raceName_ch
      distance
      go_ch
      raceTrack { description_ch description_en }
      raceCourse { description_ch displayCode }
      raceClass_ch
      runners {
        no
        status
        name_ch
        name_en
        barrierDrawNumber
        handicapWeight
        winOdds
        last6run
        priority
        jockey { name_ch name_en }
        trainer { name_ch name_en }
        horse { code }
      }
    }
  }
}`;

const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    query: OVERSEAS_RACING_QUERY,
    variables: { date: "2026-12-06", venueCode: "S1" },
  }),
});
const json = await res.json();
if (json.errors?.length) {
  console.log("ERR", json.errors[0].message);
  process.exit(1);
}
const m = json.data?.raceMeetings?.[0];
const r1 = m?.races?.[0];
const declared = r1?.runners?.filter((x) => x.status === "Declared") ?? [];
console.log("ok", m?.country?.namech, m?.totalNumberOfRace);
console.log("R1", r1?.raceName_ch, r1?.go_ch, r1?.raceTrack?.description_ch);
console.log(
  "horses",
  declared.slice(0, 4).map((x) => `${x.no} ${x.name_ch} ${x.winOdds}`),
);
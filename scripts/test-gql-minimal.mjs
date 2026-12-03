const RACE_CARD_QUERY = `
query raceMeetings($date: String, $venueCode: String) {
  activeMeetings: raceMeetings {
    venueCode
    date
    status
  }
  raceMeetings(date: $date, venueCode: $venueCode) {
    venueCode
    date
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
        horse { code id }
        barrierDrawNumber
        handicapWeight
        currentRating
        last6run
        priority
        winOdds
        jockey { name_ch name_en }
        trainer { name_ch name_en }
      }
    }
  }
}`;

const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    query: RACE_CARD_QUERY,
    variables: { date: "2026-07-08", venueCode: "HV" },
  }),
});
const json = await res.json();
console.log(json.errors ?? "ok");
const m = json.data?.raceMeetings?.[0];
console.log("meeting", m?.venueCode, m?.races?.length);
const r5 = m?.races?.find((r) => Number(r.no) === 5);
console.log(
  "R5",
  r5?.runners?.filter((x) => x.status === "Declared").length,
  r5?.runners?.[0]?.name_ch,
);

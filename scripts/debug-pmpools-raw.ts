const HORSE_ODDS_QUERY = `
query racing($date: String, $venueCode: String, $oddsTypes: [OddsType], $raceNo: Int) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    pmPools(oddsTypes: $oddsTypes, raceNo: $raceNo) {
      oddsType
      oddsNodes {
        combString
        oddsValue
      }
    }
  }
}`;

async function main() {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: HORSE_ODDS_QUERY,
      variables: {
        date: "2026-07-08",
        venueCode: "HV",
        raceNo: 5,
        oddsTypes: ["WIN"],
      },
    }),
  });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2).slice(0, 3000));
}

main().catch(console.error);

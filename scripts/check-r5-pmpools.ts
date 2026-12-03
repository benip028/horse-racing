const ODDS_QUERY = `
query($date: String, $venueCode: String, $raceNo: Int) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    pmPools(oddsTypes: [WIN], raceNo: $raceNo) {
      oddsType
      status
      lastUpdateTime
      oddsNodes {
        combString
        oddsValue
        hotFavourite
        bankerOdds
      }
    }
    races(no: $raceNo) {
      no
      runners {
        no
        name_ch
        winOdds
      }
    }
  }
}`;

async function main() {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: ODDS_QUERY,
      variables: { date: "2026-07-08", venueCode: "HV", raceNo: 5 },
    }),
  });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2).slice(0, 4000));
}

main().catch(console.error);

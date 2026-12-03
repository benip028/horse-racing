const horseOddsQuery = `
query racing($date: String, $venueCode: String, $oddsTypes: [OddsType], $raceNo: Int) {
  raceMeetings(date: $date, venueCode: $venueCode) {
    pmPools(oddsTypes: $oddsTypes, raceNo: $raceNo) {
      oddsType
      oddsNodes {
        combString
        oddsValue
        hotFavourite
      }
    }
  }
}`;

async function main() {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: horseOddsQuery,
      variables: {
        date: "2026-07-08",
        venueCode: "HV",
        raceNo: 5,
        oddsTypes: ["WIN"],
      },
    }),
  });
  const json = await res.json();
  const pools = json.data?.raceMeetings?.[0]?.pmPools ?? [];
  for (const p of pools) {
    console.log("pool", p.oddsType, "nodes", p.oddsNodes?.length);
    for (const n of (p.oddsNodes ?? []).slice(0, 15)) {
      console.log(" ", n.combString, n.oddsValue, n.hotFavourite);
    }
  }
}

main().catch(console.error);

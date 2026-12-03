import { HorseRacingAPI } from "@gikndue/hkjc-api";

async function main() {
  const api = new HorseRacingAPI();
  const pools = await api.getRaceOddsWithDateAndVenueCode(
    "2026-07-08",
    "HV",
    5,
    ["WIN"],
  );
  for (const p of pools) {
    console.log("pool", p.oddsType, "nodes", p.oddsNodes?.length);
    for (const n of p.oddsNodes ?? []) {
      console.log(" ", n.combString, n.oddsValue, n.hotFavourite);
    }
  }
}

main().catch(console.error);

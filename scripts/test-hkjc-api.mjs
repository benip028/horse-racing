import { HorseRacingAPI } from "@gikndue/hkjc-api";

const api = new HorseRacingAPI();
const all = await api.getAllRaces();
const meeting = all[0];
console.log("meeting", meeting.date, meeting.venueCode, meeting.totalNumberOfRace);

for (const race of meeting.races) {
  const declared = race.runners?.filter((r) => r.status === "Declared") ?? [];
  console.log(
    `R${race.no}`,
    declared.length,
    "wagering",
    race.wageringFieldSize,
    race.raceName_ch,
  );
  if (race.no === 5) {
    for (const r of declared) {
      console.log(" ", r.no, r.name_ch, r.name_en);
    }
  }
}

// Also try ST explicitly
const st = await api.getRaceWithDateAndVenueCode("2026-07-08", "ST", 5);
console.log("ST R5", st ? st.runners?.length : "null");

const hv = await api.getRaceWithDateAndVenueCode("2026-07-08", "HV", 5);
console.log("HV R5", hv ? hv.runners?.filter((r) => r.status === "Declared").length : "null");

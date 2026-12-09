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
        horse { code id }
        barrierDrawNumber
        handicapWeight
        last6run
        priority
        winOdds
        jockey { name_ch name_en }
        trainer { name_ch name_en }
      }
    }
  }
}`;

const headers = {
  "Content-Type": "application/json",
  Accept: "application/json",
  Origin: "https://racing.hkjc.com",
  Referer: "https://racing.hkjc.com/",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
};

async function run(venueCode) {
  const res = await fetch("https://info.cld.hkjc.com/graphql/base/", {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: RACE_CARD_QUERY,
      variables: { date: "2026-12-06", venueCode },
    }),
  });
  const text = await res.text();
  if (text.startsWith("<")) {
    console.log(venueCode, "HTML", res.status);
    return;
  }
  const json = JSON.parse(text);
  if (json.errors?.length) {
    console.log(venueCode, json.errors[0].message);
    return;
  }
  const am = json.data?.activeMeetings;
  console.log("active", am?.map((m) => `${m.date} ${m.venueCode}`).join(", "));
  const m = json.data?.raceMeetings?.[0];
  console.log(
    venueCode,
    "ok",
    m?.country?.namech,
    m?.totalNumberOfRace,
    m?.races?.[0]?.raceName_ch,
  );
}

await run("ST");
await run("S1");
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { createClient } from "@supabase/supabase-js";
import { getCompletedRaces } from "../src/lib/racing/repository";

function loadEnv() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) {
      process.env[t.slice(0, i).trim()] = t.slice(i + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  }
}

async function main() {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const sb = createClient(url, key);
  if (!sb) {
    process.stdout.write("no supabase\n");
    return;
  }

  const { data: oct25 } = await sb
    .from("races")
    .select("id, race_date, race_no, venue, status")
    .eq("race_date", "2026-10-25")
    .order("race_no");

  process.stdout.write(`oct25 races: ${oct25?.length ?? 0}\n`);
  for (const r of oct25 ?? []) {
    const { count } = await sb
      .from("race_entries")
      .select("id", { count: "exact", head: true })
      .eq("race_id", r.id)
      .not("finish_placing", "is", null);
    process.stdout.write(
      `  R${r.race_no} status=${r.status} with_placing=${count ?? 0}\n`,
    );
  }

  const { data: entriesSample } = await sb
    .from("race_entries")
    .select("race_id")
    .not("finish_placing", "is", null)
    .limit(1001);

  process.stdout.write(
    `entries with placing (default limit fetch): ${entriesSample?.length ?? 0}\n`,
  );

  const completed = await getCompletedRaces(60);
  const dates = [
    ...new Set(completed.map((r) => String(r.race_date).slice(0, 10))),
  ];
  process.stdout.write(
    `getCompletedRaces: ${completed.length} rows, dates: ${dates.join(", ")}\n`,
  );
  process.stdout.write(
    `newest: ${completed
      .slice(0, 8)
      .map((r) => `${String(r.race_date).slice(0, 10)} R${r.race_no}`)
      .join(", ")}\n`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

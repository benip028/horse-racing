import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

function loadEnv() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

async function main() {
  const raceId = "f3356ec1-6392-4e1b-83a0-3fb3f021316d";
  const { data: race } = await sb.from("races").select("*").eq("id", raceId).single();
  const { data: entries } = await sb
    .from("race_entries")
    .select("horse_no, draw, win_odds, finish_placing, horses(name, external_id)")
    .eq("race_id", raceId)
    .order("horse_no");

  console.log("race", race?.race_date, race?.venue, "R" + race?.race_no, race?.status);
  for (const e of entries ?? []) {
    const h = Array.isArray(e.horses) ? e.horses[0] : e.horses;
    console.log("#" + e.horse_no, (h as { name: string })?.name, "odds", e.win_odds, "placing", e.finish_placing);
  }
}

main().catch(console.error);

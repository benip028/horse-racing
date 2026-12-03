import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) {
    console.log("FAIL .env.local missing");
    process.exit(1);
  }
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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  console.log("ENV");
  console.log("  NEXT_PUBLIC_SUPABASE_URL:", url ? "set" : "MISSING");
  console.log("  SUPABASE_SERVICE_ROLE_KEY:", service ? "set" : "MISSING");
  console.log("  NEXT_PUBLIC_SUPABASE_ANON_KEY:", anon ? "set" : "MISSING");

  if (!url || !service) {
    console.log("\nFAIL cannot test DB without URL + service role key");
    process.exit(1);
  }

  const supabase = createClient(url, service, {
    auth: { persistSession: false },
  });

  const tables = ["markets", "races", "race_entries", "sync_logs"] as const;
  for (const table of tables) {
    const { count, error } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) {
      console.log(`\nTABLE ${table}: ERROR ${error.message} (${error.code})`);
    } else {
      console.log(`\nTABLE ${table}: ok, rows ≈ ${count ?? 0}`);
    }
  }

  const { data: latest } = await supabase
    .from("races")
    .select("race_date, venue, race_no")
    .order("race_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  console.log(
    "\nLATEST RACE:",
    latest
      ? `${latest.race_date} ${latest.venue} R${latest.race_no}`
      : "(none)",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

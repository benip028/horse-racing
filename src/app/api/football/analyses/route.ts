import { NextResponse } from "next/server";
import { listFootballAnalyses } from "@/lib/football/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, analyses: [] });
  }
  const analyses = await listFootballAnalyses(50);
  return NextResponse.json({ configured: true, analyses });
}
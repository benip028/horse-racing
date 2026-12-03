import { NextResponse } from "next/server";
import { getLatestAnalyses } from "@/lib/analysis/analyze-race";

export async function GET() {
  const analyses = await getLatestAnalyses(20);
  return NextResponse.json({ analyses });
}

import { NextResponse } from "next/server";
import { getDashboardStats } from "@/lib/racing/repository";

export async function GET() {
  const stats = await getDashboardStats();
  return NextResponse.json(stats, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

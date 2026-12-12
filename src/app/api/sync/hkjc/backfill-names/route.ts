import { NextRequest, NextResponse } from "next/server";
import { runChineseNameBackfillWithLog } from "@/lib/racing/backfill-chinese-names";
import { requireApiAdmin, isGuardResponse } from "@/lib/auth/api-guard";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const maxDuration = 300;
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin();
    if (isGuardResponse(admin)) return admin;

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase 未設定，無法重刷馬名" },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const dryRun = Boolean(body.dryRun);

    const result = await runChineseNameBackfillWithLog({
      dryRun,
      delayMs: Number(body.delayMs) || 600,
      onProgress: (msg) => console.log(`[HKJC 中文馬名] ${msg}`),
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "重刷失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    method: "POST",
    description: "將資料庫內所有賽事的馬名、騎師、練馬師重刷為中文",
    body: {
      dryRun: "optional — 只試跑不寫入",
      delayMs: "optional — 每場間隔毫秒（預設 600）",
    },
    note: "預計 5–10 分鐘（視賽事數量），並會移除無效場次（如 R10–R12）",
  });
}

import { NextResponse } from "next/server";
import {
  getRuntimeFbConfig,
  getRuntimeV38Config,
} from "@/lib/settings/system-settings";

export const runtime = "nodejs";

/** 全站運行參數（唯讀）；分析 API 與前端顯示用 */
export async function GET() {
  const [v38, fb] = await Promise.all([
    getRuntimeV38Config(),
    getRuntimeFbConfig(),
  ]);
  return NextResponse.json({ v38, fb });
}
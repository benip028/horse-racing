import { NextRequest, NextResponse } from "next/server";
import { isGuardResponse, requireApiMember } from "@/lib/auth/api-guard";
import { mergeV38Config, type V38Config } from "@/lib/analysis/v38-config";
import { mergeFbConfig, type FbConfig } from "@/lib/football/fb-config";
import {
  getRuntimeFbConfig,
  getRuntimeV38Config,
  isAdminMember,
  saveRuntimeFbConfig,
  saveRuntimeV38Config,
} from "@/lib/settings/system-settings";

export const runtime = "nodejs";

export async function PUT(request: NextRequest) {
  const member = await requireApiMember();
  if (isGuardResponse(member)) return member;
  if (!isAdminMember(member)) {
    return NextResponse.json(
      { error: "僅管理員可調整全站參數" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    if (body.v38) {
      const next = mergeV38Config(body.v38 as Partial<V38Config>);
      await saveRuntimeV38Config(next);
    }
    if (body.fb) {
      const next = mergeFbConfig(body.fb as Partial<FbConfig>);
      await saveRuntimeFbConfig(next);
    }

    const [v38, fb] = await Promise.all([
      getRuntimeV38Config(),
      getRuntimeFbConfig(),
    ]);
    return NextResponse.json({ ok: true, v38, fb });
  } catch (error) {
    const message = error instanceof Error ? error.message : "儲存失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
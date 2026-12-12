"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  PLAN_FEATURES,
  PLAN_LABEL,
  type MemberPlan,
} from "@/lib/auth/membership";

type MeResponse = {
  configured: boolean;
  user: { id: string; email: string | undefined } | null;
  profile: {
    displayName: string | null;
    plan: MemberPlan;
    createdAt: string;
  } | null;
};

export default function AccountPanel() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/account/me", { cache: "no-store" });
    const data = (await res.json()) as MeResponse;
    setMe(data);
    setDisplayName(data.profile?.displayName ?? "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile() {
    setSaving(true);
    setNote(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "儲存失敗");
      setNote("已更新暱稱");
      await load();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "儲存失敗");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  if (!me) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
        載入中…
      </div>
    );
  }

  if (!me.configured) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        請設定 Supabase 環境變數並執行 migration 012_membership.sql。
      </div>
    );
  }

  if (!me.user) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-700">
        尚未登入。請由側欄「登入」進入。
      </div>
    );
  }

  const plan = me.profile?.plan ?? "free";

  return (
    <div className="space-y-6">
      {plan === "admin" && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">管理員</p>
          <p className="mt-1">
            可於{" "}
            <a href="/admin/members" className="font-semibold underline">
              會員管理
            </a>{" "}
            新增／編輯會員、調整方案與單項功能權限。
          </p>
        </section>
      )}
      <section className="rounded-xl border border-zinc-200 bg-white p-6">
        <p className="text-xs font-semibold uppercase text-zinc-500">會員等級</p>
        <p className="mt-2 text-2xl font-bold text-emerald-800">
          {PLAN_LABEL[plan]}
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          {PLAN_FEATURES[plan].map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        {plan === "free" && (
          <p className="mt-4 text-xs text-zinc-500">
            升級專業會員（付費）尚未接上金流；如需手動開通請聯絡管理員在 Supabase
            將 profiles.plan 設為 pro。
          </p>
        )}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-6">
        <p className="text-sm font-semibold text-zinc-900">帳戶資料</p>
        <p className="mt-1 text-sm text-zinc-600">電郵：{me.user.email}</p>
        <p className="text-sm text-zinc-600">
          註冊：
          {me.profile?.createdAt
            ? new Date(me.profile.createdAt).toLocaleString("zh-HK", {
                timeZone: "Asia/Hong_Kong",
              })
            : "—"}
        </p>

        <label className="mt-4 block text-sm">
          <span className="font-medium text-zinc-700">暱稱</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 w-full max-w-sm rounded-lg border border-zinc-300 px-3 py-2"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveProfile()}
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "儲存中…" : "儲存暱稱"}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-800"
          >
            登出
          </button>
        </div>
        {note && <p className="mt-2 text-sm text-zinc-600">{note}</p>}
      </section>
    </div>
  );
}
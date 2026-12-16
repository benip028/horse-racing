"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PLAN_LABEL, type MemberPlan } from "@/lib/auth/membership";
import { isAuthRequired } from "@/lib/auth/config";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type MeResponse = {
  configured: boolean;
  user: { id: string; email: string | undefined } | null;
  profile: {
    displayName: string | null;
    plan: MemberPlan;
  } | null;
};

export default function UserMenu() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setMe({ configured: false, user: null, profile: null });
      return;
    }
    const res = await fetch("/api/account/me", { cache: "no-store" });
    const data = (await res.json()) as MeResponse;
    setMe(data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isSupabaseConfigured()) {
    return (
      <p className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
        未設定 Supabase，會員功能已停用
      </p>
    );
  }

  if (!me) {
    return <p className="mt-4 text-xs text-zinc-400">載入帳戶…</p>;
  }

  if (!me.user) {
    return (
      <div className="mt-4 space-y-2 border-t border-zinc-200 pt-4">
        {isAuthRequired() ? (
          <Link
            href="/login"
            className="block rounded-xl bg-emerald-600 px-3 py-2.5 text-center text-sm font-semibold text-white"
          >
            登入
          </Link>
        ) : (
          <>
            <Link
              href="/login"
              className="block rounded-xl border border-zinc-300 px-3 py-2.5 text-center text-sm font-semibold text-zinc-800"
            >
              登入
            </Link>
            <Link
              href="/register"
              className="block text-center text-xs text-emerald-700 underline"
            >
              註冊會員
            </Link>
          </>
        )}
      </div>
    );
  }

  const label = me.profile?.displayName ?? me.user.email ?? "會員";
  const plan = me.profile?.plan ?? "free";
  const isAdmin = plan === "admin";

  return (
    <div className="mt-4 border-t border-zinc-200 pt-4">
      {isAdmin && (
        <Link
          href="/admin/members"
          className="mb-2 block rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-900"
        >
          會員管理
        </Link>
      )}
      <Link
        href="/account"
        className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-zinc-100"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
          {label.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-zinc-900">
            {label}
          </span>
          <span className="block text-[11px] text-zinc-500">
            {PLAN_LABEL[plan]} · 帳戶
          </span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={signingOut}
        className="mt-2 w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm font-semibold text-zinc-800 disabled:opacity-60"
      >
        {signingOut ? "登出中…" : "登出"}
      </button>
    </div>
  );
}
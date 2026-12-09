"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/browser";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type Mode = "login" | "register";

function AuthFormInner({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!configured) {
      setError("請先設定 NEXT_PUBLIC_SUPABASE_URL 與 ANON_KEY");
      return;
    }

    const supabase = createBrowserClient();
    if (!supabase) {
      setError("無法連線 Supabase");
      return;
    }

    setLoading(true);
    try {
      if (mode === "register") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split("@")[0] },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          router.replace(next);
          router.refresh();
          return;
        }
        setMessage("註冊成功。若專案要求信箱驗證，請到電郵按連結後再登入。");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        router.replace(next);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失敗");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
      {!configured && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          未設定 Supabase 時無法使用會員功能。請複製 .env.local.example 並執行 migration
          012。
        </p>
      )}

      {mode === "register" && (
        <label className="block text-sm">
          <span className="font-medium text-zinc-700">暱稱</span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2.5"
            placeholder="顯示名稱"
            autoComplete="nickname"
          />
        </label>
      )}

      <label className="block text-sm">
        <span className="font-medium text-zinc-700">電郵</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2.5"
          autoComplete="email"
        />
      </label>

      <label className="block text-sm">
        <span className="font-medium text-zinc-700">密碼</span>
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2.5"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
      </label>

      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      {message && <p className="text-sm text-emerald-800">{message}</p>}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {loading ? "處理中…" : mode === "login" ? "登入" : "註冊會員"}
      </button>

      <p className="text-center text-sm text-zinc-600">
        {mode === "login" ? (
          <>
            未有帳號？{" "}
            <Link href="/register" className="font-semibold text-emerald-700 underline">
              免費註冊
            </Link>
          </>
        ) : (
          <>
            已有帳號？{" "}
            <Link href="/login" className="font-semibold text-emerald-700 underline">
              登入
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

export default function AuthForm({ mode }: { mode: Mode }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">載入中…</p>}>
      <AuthFormInner mode={mode} />
    </Suspense>
  );
}
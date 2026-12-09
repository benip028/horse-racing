export function isSupabaseAuthConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/** 已設定 Supabase 時預設須登入；設 NEXT_PUBLIC_REQUIRE_AUTH=false 可關閉（本機除錯） */
export function isAuthRequired(): boolean {
  if (!isSupabaseAuthConfigured()) return false;
  return process.env.NEXT_PUBLIC_REQUIRE_AUTH !== "false";
}

export const AUTH_PUBLIC_PREFIXES = [
  "/login",
  "/register",
  "/auth/",
] as const;

export function isAuthPublicPath(pathname: string): boolean {
  return AUTH_PUBLIC_PREFIXES.some(
    (p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p),
  );
}
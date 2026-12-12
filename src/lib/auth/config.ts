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

/** 啟用登入時仍不檢查 session 的 API（登出等） */
export const API_AUTH_EXEMPT = ["/api/auth/signout"] as const;

export function isAuthPublicPath(pathname: string): boolean {
  return AUTH_PUBLIC_PREFIXES.some(
    (p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p),
  );
}

export function isApiAuthExempt(pathname: string): boolean {
  return API_AUTH_EXEMPT.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}
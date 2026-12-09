import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "註冊" };

export default function RegisterPage() {
  return (
    <>
      <h2 className="mb-6 text-lg font-semibold text-zinc-900">註冊會員</h2>
      <p className="mb-4 text-sm text-zinc-600">
        註冊後可使用賽馬 V3.8、足球分析與個人覆盤資料（需 Supabase 已啟用 Auth）。
      </p>
      <AuthForm mode="register" />
    </>
  );
}
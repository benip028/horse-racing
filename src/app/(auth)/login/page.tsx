import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "登入" };

export default function LoginPage() {
  return (
    <>
      <h2 className="mb-6 text-lg font-semibold text-zinc-900">登入</h2>
      <AuthForm mode="login" />
    </>
  );
}
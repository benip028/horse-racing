import AccountPanel from "@/components/auth/AccountPanel";

export const metadata = { title: "會員中心" };

export default function AccountPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">會員中心</h1>
        <p className="mt-1 text-sm text-zinc-500">
          帳戶資料、會員等級與登出
        </p>
      </div>
      <AccountPanel />
    </>
  );
}
import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-12">
      <div className="mb-8 text-center">
        <Link href="/" className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
          HKJC Analytics
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-zinc-900">會員帳戶</h1>
      </div>
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        {children}
      </div>
    </div>
  );
}
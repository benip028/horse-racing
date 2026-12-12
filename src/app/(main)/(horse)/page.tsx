import SyncSection from "@/components/SyncSection";
import { hasLocalMeetingOnIsoDate } from "@/lib/collectors/hkjc";
import { getDashboardStats } from "@/lib/racing/repository";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import Link from "next/link";

export default async function RacingHomePage() {
  const stats = await getDashboardStats();
  const supabaseReady = isSupabaseConfigured();
  const hkToday = stats.hkToday ?? "";
  const latestIso = stats.latestRaceDate
    ? String(stats.latestRaceDate).slice(0, 10)
    : null;
  let todayLocalMeeting = false;
  if (hkToday) {
    try {
      todayLocalMeeting = await hasLocalMeetingOnIsoDate(hkToday);
    } catch {
      todayLocalMeeting = false;
    }
  }
  const todayHkRaceCount = stats.todayRaces?.length ?? 0;
  const todayOverseasRaceCount =
    stats.todayOverseasRaces?.length ?? stats.todayJpRaces?.length ?? 0;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">賽馬資料</h1>
          <p className="mt-1 text-sm text-zinc-500">
            資料同步與資料庫狀態；專業分析請切換上方「專業分析」
          </p>
        </div>
        <div
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            supabaseReady
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {supabaseReady ? "Supabase 已設定" : "待設定 Supabase"}
        </div>
      </div>

      {latestIso && hkToday && (
        <RaceCalendarNotice
          hkToday={hkToday}
          latestIso={latestIso}
          todayLocalMeeting={todayLocalMeeting}
          todayHkRaceCount={todayHkRaceCount}
          todayOverseasRaceCount={todayOverseasRaceCount}
        />
      )}

      <section className="mb-6 grid gap-3 sm:grid-cols-3 sm:gap-4">
        <OverviewCard
          title="最新本地賽馬日"
          value={latestIso ?? "尚未同步"}
          subtitle={`香港曆今日 ${hkToday || "—"}。此欄為資料庫最近一個沙田／谷草賽馬日，不是今日日期`}
        />
        <OverviewCard
          title="已收錄賽事"
          value={String(stats.totalRaces)}
          subtitle="寫入 Supabase 後更新"
        />
        <OverviewCard
          title="參賽紀錄"
          value={String(stats.totalEntries)}
          subtitle="馬匹、騎師、練馬師、賠率"
        />
      </section>

      <section className="mb-6 grid gap-3 sm:grid-cols-2">
        <QuickLinkCard
          href="/racing/analyze"
          title="V3.8 專業分析"
          description="三重彩、即時賠率追蹤"
          accent="violet"
        />
        <QuickLinkCard
          href="/racing/reports"
          title="表現報告"
          description="回測、概率校准、自動調參"
          accent="emerald"
        />
      </section>

      {!supabaseReady && (
        <section className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
          <h2 className="font-semibold text-amber-900">設定 Supabase</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-amber-900">
            <li>
              前往{" "}
              <a
                href="https://supabase.com"
                className="underline"
                target="_blank"
                rel="noreferrer"
              >
                supabase.com
              </a>{" "}
              建立專案
            </li>
            <li>
              在 SQL Editor 依序執行{" "}
              <code className="rounded bg-amber-100 px-1">
                001_initial_schema.sql
              </code>
              、{" "}
              <code className="rounded bg-amber-100 px-1">
                003_analysis_schema.sql
              </code>
              、{" "}
              <code className="rounded bg-amber-100 px-1">
                008_football_schema.sql
              </code>
              、{" "}
              <code className="rounded bg-amber-100 px-1">
                009_football_odds_snapshots.sql
              </code>
              、{" "}
              <code className="rounded bg-amber-100 px-1">
                010_football_fundamentals.sql
              </code>
            </li>
            <li>
              複製{" "}
              <code className="rounded bg-amber-100 px-1">.env.local.example</code>{" "}
              為 <code className="rounded bg-amber-100 px-1">.env.local</code>{" "}
              並填入金鑰
            </li>
            <li>重新啟動開發伺服器後執行同步</li>
          </ol>
        </section>
      )}

      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-zinc-900">手動提取資料</h2>
        <p className="mt-1 text-sm text-zinc-500">
          初次匯入歷史資料後，日常只需按「更新最新賽事」補充新賽馬日。
        </p>
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 sm:mt-6 sm:p-6">
          <p className="text-sm text-zinc-600">
            <strong>初次匯入歷史（約 3 個月）</strong>
            ：建立 V3.8 分析所需的騎師、近況、檔位統計，僅需執行一次。
            <strong className="mt-2 block">更新最新賽事</strong>
            ：自動比對資料庫最新日期，只抓取之後的新賽馬日。
          </p>
          <div className="mt-4">
            <SyncSection />
          </div>
        </div>
      </section>
    </>
  );
}

function RaceCalendarNotice({
  hkToday,
  latestIso,
  todayLocalMeeting,
  todayHkRaceCount,
  todayOverseasRaceCount,
}: {
  hkToday: string;
  latestIso: string;
  todayLocalMeeting: boolean;
  todayHkRaceCount: number;
  todayOverseasRaceCount: number;
}) {
  if (latestIso >= hkToday && todayHkRaceCount > 0) {
    return (
      <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
        已收錄今日（{hkToday}）本地賽事 {todayHkRaceCount} 場；臨場賠率請用「刷新本賽馬日排位」。
      </div>
    );
  }

  if (
    latestIso < hkToday &&
    !todayLocalMeeting &&
    todayHkRaceCount === 0
  ) {
    return (
      <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
        <strong>為何仍顯示 {latestIso}？</strong> 馬會在{" "}
        <strong>{hkToday}</strong>（今日曆）<strong>沒有沙田／谷草賽事</strong>
        ，所以「最新本地賽馬日」仍是上一個賽馬日 {latestIso}（例如跑馬地），
        <strong>不是同步失敗</strong>。下一個本地賽馬日出現時，按「更新最新賽事」即可。
        {todayOverseasRaceCount > 0 ? (
          <span className="mt-1 block">
            資料庫已有今日海外轉播 {todayOverseasRaceCount} 場，請至「專業分析」選海外場次。
          </span>
        ) : (
          <span className="mt-1 block">
            若今日為<strong>海外轉播賽馬日</strong>，請在下方按「同步今日海外轉播」。
          </span>
        )}
      </div>
    );
  }

  if (todayLocalMeeting && todayHkRaceCount === 0 && latestIso < hkToday) {
    return (
      <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        馬會顯示今日（{hkToday}）有本地賽事，但資料庫仍停在 {latestIso}。請按下方
        <strong>「更新最新賽事」</strong>或橘色區「強制抓取 {hkToday} 排位」。
      </div>
    );
  }

  return null;
}

function OverviewCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {title}
      </div>
      <div className="mt-2 text-2xl font-bold text-zinc-900 sm:text-3xl">{value}</div>
      <div className="mt-1 text-sm text-zinc-500">{subtitle}</div>
    </div>
  );
}

function QuickLinkCard({
  href,
  title,
  description,
  accent,
}: {
  href: string;
  title: string;
  description: string;
  accent: "violet" | "emerald";
}) {
  const styles =
    accent === "violet"
      ? "border-violet-200 bg-violet-50/60 hover:bg-violet-50 text-violet-900"
      : "border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 text-emerald-900";

  return (
    <Link
      href={href}
      className={`block rounded-xl border p-4 shadow-sm transition sm:p-5 ${styles}`}
    >
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm opacity-80">{description}</p>
      <p className="mt-3 text-sm font-medium">前往 →</p>
    </Link>
  );
}
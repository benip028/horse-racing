"use client";

import type { FootballFundamentals, FootballTeamFormSummary } from "@/types/football";

export default function FootballFundamentalsPanel({
  data,
}: {
  data: FootballFundamentals;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-50/80 p-4 sm:p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          Phase B · 基本面
        </p>
        <p className="mt-1 text-sm text-slate-800">{data.narrative}</p>
        <p className="mt-1 text-xs text-slate-500">
          賽果樣本庫 {data.sampleTotal} 場 · 近況取最近 {data.homeForm.recent.length}{" "}
          場 · {data.injuriesNote}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <FormCard title="主隊近況（總）" form={data.homeForm} />
        <FormCard title="客隊近況（總）" form={data.awayForm} />
        <FormCard title="主隊主場" form={data.homeAtHome} />
        <FormCard title="客隊客場" form={data.awayAtAway} />
      </div>

      {data.h2h.total > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            對戰 H2H（最多 15 場，以本場主隊為準）
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            {data.h2h.homeWins} 勝 {data.h2h.draws} 和 {data.h2h.awayWins} 負
            {data.h2h.homeUnbeatenVsAway > 0 &&
              ` · 連續不敗 ${data.h2h.homeUnbeatenVsAway} 場`}
          </p>
          <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-slate-700">
            {data.h2h.matches.map((m) => (
              <li key={`${m.date}-${m.score}`} className="border-t border-slate-200 py-1.5">
                {m.date} · {m.homeTeam} {m.score} {m.awayTeam}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function FormCard({
  title,
  form,
}: {
  title: string;
  form: FootballTeamFormSummary;
}) {
  if (form.sampleSize === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
        <p className="mt-2 text-xs text-slate-500">尚無賽果</p>
      </div>
    );
  }

  const gd = form.goalsFor - form.goalsAgainst;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      <p className="mt-1 text-lg font-bold text-slate-900">
        {form.wins}勝 {form.draws}和 {form.losses}負
        <span className="ml-2 text-sm font-normal text-slate-600">
          進失 {form.goalsFor}:{form.goalsAgainst}（{gd >= 0 ? "+" : ""}
          {gd}）
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {form.recent.map((m) => (
          <span
            key={`${m.date}-${m.opponent}`}
            className={`rounded px-1.5 py-0.5 text-xs font-bold ${
              m.outcome === "W"
                ? "bg-emerald-100 text-emerald-800"
                : m.outcome === "L"
                  ? "bg-red-100 text-red-800"
                  : "bg-zinc-100 text-zinc-700"
            }`}
            title={`${m.date} ${m.venue} v ${m.opponent} ${m.score}`}
          >
            {m.outcome}
          </span>
        ))}
      </div>
    </div>
  );
}
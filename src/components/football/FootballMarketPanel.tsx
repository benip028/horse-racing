"use client";

import { useEffect, useState } from "react";
import type {
  FootballIntegrityAssessment,
  FootballMarketReport,
} from "@/types/football";

export default function FootballMarketPanel({ matchId }: { matchId: string }) {
  const [report, setReport] = useState<FootballMarketReport | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    setLoading(true);
    setHint(null);
    void fetch(`/api/football/odds?matchId=${encodeURIComponent(matchId)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.supabaseConfigured === false) {
          setReport(null);
          setHint(data.message ?? "Supabase 未設定");
          return;
        }
        setReport(data.report as FootballMarketReport);
        if (data.report?.snapshotCount === 0) {
          setHint("尚無盤口快照；請先「執行分析」或開啟臨場自動更新。");
        }
      })
      .catch(() => {
        if (!cancelled) setHint("無法載入盤口報告");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  if (loading && !report) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-900">
        載入 Phase A 盤口報告…
      </div>
    );
  }

  if (hint && !report?.snapshotCount) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-900">
        {hint}
      </div>
    );
  }

  if (!report || report.snapshotCount === 0) return null;

  return (
    <div className="space-y-4 rounded-xl border border-amber-300 bg-gradient-to-b from-amber-50 to-white p-4 sm:p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
          Phase A／D · 盤口走勢與 Edge（HAD／HHA／HIL）
        </p>
        <p className="mt-1 text-sm text-zinc-600">
          快照 {report.snapshotCount} 筆
          {report.openingAt && (
            <>
              {" "}
              · 初盤{" "}
              {new Date(report.openingAt).toLocaleString("zh-HK", {
                timeZone: "Asia/Hong_Kong",
              })}
            </>
          )}
          {report.latestAt && report.snapshotCount > 1 && (
            <>
              {" "}
              · 最新{" "}
              {new Date(report.latestAt).toLocaleString("zh-HK", {
                timeZone: "Asia/Hong_Kong",
              })}
            </>
          )}
          {report.overroundLatest != null && (
            <>
              {" "}
              · 抽水 {(report.overroundLatest * 100 - 100).toFixed(1)}%
            </>
          )}
        </p>
      </div>

      {report.steamAlert && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-950">
          {report.steamAlert}
        </div>
      )}

      {report.integrity?.computed && (
        <IntegrityBlock assessment={report.integrity} />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <MotionTable report={report} />
        <EdgeTable report={report} />
      </div>

      {report.hhaMovement.length > 0 && (
        <HhaMotionTable report={report} />
      )}

      {report.hilMovement.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <HilMotionTable report={report} />
          <HilEdgeTable report={report} />
        </div>
      )}
    </div>
  );
}

function MotionTable({ report }: { report: FootballMarketReport }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-800">初盤 vs 臨場（HAD 賠率）</h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="pb-2">選項</th>
            <th className="pb-2">初盤</th>
            <th className="pb-2">最新</th>
            <th className="pb-2">變動</th>
            <th className="pb-2">隱含%</th>
          </tr>
        </thead>
        <tbody>
          {report.movement.map((m) => (
            <tr key={m.key} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{m.label}</td>
              <td className="py-2 tabular-nums">
                {m.openOdds?.toFixed(2) ?? "—"}
              </td>
              <td className="py-2 tabular-nums">
                {m.latestOdds?.toFixed(2) ?? "—"}
              </td>
              <td
                className={`py-2 tabular-nums ${
                  m.movePct != null && m.movePct < 0
                    ? "text-red-700"
                    : m.movePct != null && m.movePct > 0
                      ? "text-emerald-700"
                      : ""
                }`}
              >
                {m.movePct != null ? `${m.movePct > 0 ? "+" : ""}${m.movePct.toFixed(1)}%` : "—"}
              </td>
              <td className="py-2 tabular-nums text-xs text-zinc-600">
                {m.latestImplied != null
                  ? `${(m.latestImplied * 100).toFixed(1)}%`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-zinc-500">
        隱含概率 = 1÷賠率（未除抽水）；公平%見下方 Edge 表。
      </p>
    </div>
  );
}

function EdgeTable({ report }: { report: FootballMarketReport }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-800">
        模型 vs 市場（Edge，單位：百分點）
      </h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="pb-2">選項</th>
            <th className="pb-2">賠率</th>
            <th className="pb-2">市場公平%</th>
            <th className="pb-2">模型%</th>
            <th className="pb-2">Edge</th>
          </tr>
        </thead>
        <tbody>
          {report.edges.map((e) => (
            <tr key={e.key} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{e.label}</td>
              <td className="py-2 tabular-nums">{e.odds.toFixed(2)}</td>
              <td className="py-2 tabular-nums">
                {(e.marketFair * 100).toFixed(1)}%
              </td>
              <td className="py-2 tabular-nums">
                {e.modelProb != null
                  ? `${(e.modelProb * 100).toFixed(1)}%`
                  : "—"}
              </td>
              <td
                className={`py-2 tabular-nums font-semibold ${
                  e.edgePp != null && e.edgePp > 1
                    ? "text-emerald-700"
                    : e.edgePp != null && e.edgePp < -1
                      ? "text-red-700"
                      : "text-zinc-600"
                }`}
              >
                {e.edgePp != null
                  ? `${e.edgePp > 0 ? "+" : ""}${e.edgePp.toFixed(1)}`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-zinc-500">
        Edge = 融合 HAD 模型概率 − 除酖後市場公平概率；正數表示模型高於市場定價。
      </p>
    </div>
  );
}

function HhaMotionTable({
  report,
}: {
  report: import("@/types/football").FootballMarketReport;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-800">
        讓球 HHA 走勢
        {report.hhaCondition ? `（${report.hhaCondition}）` : ""}
      </h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="pb-2">選項</th>
            <th className="pb-2">初盤</th>
            <th className="pb-2">最新</th>
            <th className="pb-2">變動</th>
          </tr>
        </thead>
        <tbody>
          {report.hhaMovement.map((m) => (
            <tr key={`hha-${m.key}`} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{m.label}</td>
              <td className="py-2 tabular-nums">
                {m.openOdds?.toFixed(2) ?? "—"}
              </td>
              <td className="py-2 tabular-nums">
                {m.latestOdds?.toFixed(2) ?? "—"}
              </td>
              <td className="py-2 tabular-nums">
                {m.movePct != null
                  ? `${m.movePct > 0 ? "+" : ""}${m.movePct.toFixed(1)}%`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-zinc-500">
        盤口變更時初盤對比會重設（需同 condition 才有意義）。
      </p>
    </div>
  );
}

function HilMotionTable({
  report,
}: {
  report: import("@/types/football").FootballMarketReport;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-800">
        大細 HIL 走勢
        {report.hilCondition ? `（${report.hilCondition}）` : ""}
      </h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="pb-2">選項</th>
            <th className="pb-2">初盤</th>
            <th className="pb-2">最新</th>
            <th className="pb-2">變動</th>
          </tr>
        </thead>
        <tbody>
          {report.hilMovement.map((m) => (
            <tr key={`hil-${m.key}`} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{m.label}</td>
              <td className="py-2 tabular-nums">
                {m.openOdds?.toFixed(2) ?? "—"}
              </td>
              <td className="py-2 tabular-nums">
                {m.latestOdds?.toFixed(2) ?? "—"}
              </td>
              <td className="py-2 tabular-nums">
                {m.movePct != null
                  ? `${m.movePct > 0 ? "+" : ""}${m.movePct.toFixed(1)}%`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HilEdgeTable({
  report,
}: {
  report: import("@/types/football").FootballMarketReport;
}) {
  if (!report.hilEdges.length) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-zinc-800">
        大細模型 Edge（百分點）
      </h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr>
            <th className="pb-2">選項</th>
            <th className="pb-2">賠率</th>
            <th className="pb-2">市場公平%</th>
            <th className="pb-2">DC 模型%</th>
            <th className="pb-2">Edge</th>
          </tr>
        </thead>
        <tbody>
          {report.hilEdges.map((e) => (
            <tr key={e.key} className="border-t border-zinc-100">
              <td className="py-2 font-medium">{e.label}</td>
              <td className="py-2 tabular-nums">{e.odds.toFixed(2)}</td>
              <td className="py-2 tabular-nums">
                {(e.marketFair * 100).toFixed(1)}%
              </td>
              <td className="py-2 tabular-nums">
                {e.modelProb != null
                  ? `${(e.modelProb * 100).toFixed(1)}%`
                  : "—"}
              </td>
              <td className="py-2 tabular-nums font-semibold">
                {e.edgePp != null
                  ? `${e.edgePp > 0 ? "+" : ""}${e.edgePp.toFixed(1)}`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IntegrityBlock({
  assessment,
}: {
  assessment: FootballIntegrityAssessment;
}) {
  const border =
    assessment.level === "high" || assessment.level === "elevated"
      ? "border-rose-300 bg-rose-50/90"
      : assessment.level === "moderate"
        ? "border-amber-300 bg-amber-50/90"
        : "border-zinc-200 bg-zinc-50";

  return (
    <div className={`rounded-lg border px-3 py-3 text-sm ${border}`}>
      <p className="font-semibold text-zinc-900">
        操盤疑雲指數：{assessment.score}/100（{assessment.levelLabel}）
      </p>
      <p className="mt-1 text-zinc-800">{assessment.summary}</p>
      {assessment.signals.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-zinc-700">
          {assessment.signals.map((s) => (
            <li key={s.id}>{s.text}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        {assessment.disclaimer}
      </p>
    </div>
  );
}
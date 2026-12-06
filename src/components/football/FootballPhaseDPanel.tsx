import type { FootballPhaseDModel } from "@/types/football";

export default function FootballPhaseDPanel({ data }: { data: FootballPhaseDModel }) {
  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50/90 p-4">
      <h3 className="text-sm font-semibold text-violet-950">
        Phase D · xG／PPDA 代理 ＋ 大細模型
      </h3>
      <p className="mt-1 text-xs text-violet-800">{data.note}</p>
      <p className="mt-2 text-sm text-violet-900">{data.xgNarrative}</p>

      {!data.insufficientSample && (
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-lg bg-white/80 px-3 py-2">
            <dt className="text-xs text-violet-600">xG 代理（主）</dt>
            <dd className="font-semibold tabular-nums text-violet-950">
              {data.xgProxy.home.toFixed(2)}
            </dd>
          </div>
          <div className="rounded-lg bg-white/80 px-3 py-2">
            <dt className="text-xs text-violet-600">xG 代理（客）</dt>
            <dd className="font-semibold tabular-nums text-violet-950">
              {data.xgProxy.away.toFixed(2)}
            </dd>
          </div>
          <div className="rounded-lg bg-white/80 px-3 py-2">
            <dt className="text-xs text-violet-600">總 xG 代理</dt>
            <dd className="font-semibold tabular-nums text-violet-950">
              {data.xgProxy.total.toFixed(2)}
            </dd>
          </div>
        </dl>
      )}

      <p className="mt-3 text-xs text-violet-700">{data.ppdaNote}</p>

      {data.hilModel && (
        <div className="mt-3 rounded-lg border border-violet-200 bg-white/70 px-3 py-2 text-sm">
          <p className="font-medium text-violet-900">
            大細盤 {data.hilModel.line}（Dixon–Coles 總入球分布）
          </p>
          <p className="mt-1 text-xs text-violet-800">
            模型：大 {(data.hilModel.overProb * 100).toFixed(1)}% · 細{" "}
            {(data.hilModel.underProb * 100).toFixed(1)}% · 均值總入球{" "}
            {data.hilModel.meanTotalGoals.toFixed(2)}
          </p>
        </div>
      )}
    </div>
  );
}
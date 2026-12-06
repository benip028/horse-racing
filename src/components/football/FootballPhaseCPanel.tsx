import type { FootballPhaseCModel } from "@/types/football";

function HadRow({
  label,
  market,
  dixon,
  fused,
}: {
  label: string;
  market: number | null;
  dixon: number;
  fused: number;
}) {
  return (
    <tr className="border-t border-indigo-100">
      <td className="py-2 font-medium">{label}</td>
      <td className="py-2 tabular-nums text-zinc-600">
        {market != null ? `${(market * 100).toFixed(1)}%` : "—"}
      </td>
      <td className="py-2 tabular-nums">{(dixon * 100).toFixed(1)}%</td>
      <td className="py-2 tabular-nums font-semibold text-indigo-900">
        {(fused * 100).toFixed(1)}%
      </td>
    </tr>
  );
}

export default function FootballPhaseCPanel({
  data,
  marketFair,
}: {
  data: FootballPhaseCModel;
  marketFair: { home: number; draw: number; away: number } | null;
}) {
  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/90 p-4">
      <h3 className="text-sm font-semibold text-indigo-950">
        Phase C · Dixon–Coles ＋ 戰績 λ ＋ 貝葉斯融合
      </h3>
      <p className="mt-1 text-xs text-indigo-800">{data.note}</p>
      <p className="mt-2 text-xs text-indigo-700">
        ρ {data.rho.toFixed(2)} · 融合市場權重{" "}
        {(data.bayesianMarketWeight * 100).toFixed(0)}% · λ 混合{" "}
        {data.blendedLambdas.home.toFixed(2)} /{" "}
        {data.blendedLambdas.away.toFixed(2)}
        {data.formLambdas && (
          <>
            {" "}
            （市場 {data.marketLambdas.home.toFixed(2)}/
            {data.marketLambdas.away.toFixed(2)} → 戰績{" "}
            {data.formLambdas.home.toFixed(2)}/
            {data.formLambdas.away.toFixed(2)}，權重{" "}
            {(data.blendedLambdas.formWeight * 100).toFixed(0)}%）
          </>
        )}
      </p>
      <table className="mt-3 w-full text-sm">
        <thead className="text-left text-xs text-indigo-700">
          <tr>
            <th className="pb-2">HAD</th>
            <th className="pb-2">市場公平%</th>
            <th className="pb-2">DC 模型%</th>
            <th className="pb-2">融合%</th>
          </tr>
        </thead>
        <tbody>
          <HadRow
            label="主勝"
            market={marketFair?.home ?? null}
            dixon={data.dixonHad.home}
            fused={data.fusedHad.home}
          />
          <HadRow
            label="和局"
            market={marketFair?.draw ?? null}
            dixon={data.dixonHad.draw}
            fused={data.fusedHad.draw}
          />
          <HadRow
            label="客勝"
            market={marketFair?.away ?? null}
            dixon={data.dixonHad.away}
            fused={data.fusedHad.away}
          />
        </tbody>
      </table>
      <p className="mt-3 text-xs text-indigo-600">
        Phase A Edge 與盤口快照使用「融合%」；波膽表已改為 Dixon–Coles 概率。
      </p>
    </div>
  );
}
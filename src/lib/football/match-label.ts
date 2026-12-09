import type { FootballMatchRow } from "@/types/football";

/** 下拉選單：日期 + 開球時間 + 對陣 + 賽事 */
export function formatFootballMatchSelectLabel(m: FootballMatchRow): string {
  const kick = m.kickOffTime?.trim();
  const when = kick ? `${m.matchDate} ${kick}` : `${m.matchDate}（開球待定）`;
  return `${when} · ${m.homeTeam} v ${m.awayTeam} · ${m.tournament}`;
}
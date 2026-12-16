type EntryRow = {
  horse_no: number;
  draw: number | null;
  finish_placing?: number | null;
  horses?:
    | { name: string | null }
    | { name: string | null }[]
    | null;
  jockeys?:
    | { name: string | null }
    | { name: string | null }[]
    | null;
};

function relName(
  rel:
    | { name: string | null }
    | { name: string | null }[]
    | null
    | undefined,
): string {
  if (!rel) return "";
  const one = Array.isArray(rel) ? rel[0] : rel;
  return (one?.name ?? "").trim();
}

/** 舊版錯誤解析會把負磅寫進 jockeys、檔位寫進 trainers，檔位全 0 */
export function raceEntriesNeedRepair(entries: EntryRow[]): boolean {
  if (entries.length === 0) return false;

  const allDrawZero = entries.every((e) => !e.draw || e.draw <= 0);
  if (allDrawZero) return true;

  let weightLikeJockey = 0;
  let emptyHorseName = 0;
  for (const e of entries) {
    const jockey = relName(e.jockeys);
    if (/^\d{2,3}$/.test(jockey)) weightLikeJockey++;
    if (!relName(e.horses)) emptyHorseName++;
  }

  const n = entries.length;
  return weightLikeJockey >= Math.ceil(n / 3) || emptyHorseName >= Math.ceil(n / 2);
}
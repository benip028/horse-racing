/** HKJC GraphQL venueCode：本地 ST/HV；海外如 S1（日本）、S2 等 */
export type LocalVenueCode = "ST" | "HV";
export type MeetingVenueCode = LocalVenueCode | string;

export const LOCAL_VENUE_CODES = new Set<LocalVenueCode>(["ST", "HV"]);

export function isLocalVenueCode(code: string): code is LocalVenueCode {
  return LOCAL_VENUE_CODES.has(code as LocalVenueCode);
}

export function isOverseasVenueCode(code: string): boolean {
  return !isLocalVenueCode(code);
}

/** 資料庫 market：HK 本地；其餘（目前多為 JP）皆屬馬會海外轉播 */
export function isOverseasMarket(market: string | null | undefined): boolean {
  return Boolean(market && market !== "HK");
}
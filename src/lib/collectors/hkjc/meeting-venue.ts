/** HKJC GraphQL venueCode：本地 ST/HV；海外如 S1（日本） */
export type LocalVenueCode = "ST" | "HV";
export type MeetingVenueCode = LocalVenueCode | string;

export const LOCAL_VENUE_CODES = new Set<LocalVenueCode>(["ST", "HV"]);

export function isLocalVenueCode(code: string): code is LocalVenueCode {
  return LOCAL_VENUE_CODES.has(code as LocalVenueCode);
}

export function isOverseasVenueCode(code: string): boolean {
  return !isLocalVenueCode(code);
}
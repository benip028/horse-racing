/** PostgREST / Supabase 錯誤物件常有 message 但非 Error 實例 */
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return "未知錯誤";
}

export function throwIfSupabaseError(
  error: { message: string; code?: string } | null,
  label?: string,
): void {
  if (!error) return;
  const prefix = label ? `${label}: ` : "";
  throw new Error(`${prefix}${error.message}`);
}
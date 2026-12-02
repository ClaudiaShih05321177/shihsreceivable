/** PostgREST errors are plain objects, not necessarily Error instances. */
export function saveErrorMessage(error: unknown): string {
  if (typeof error !== "object" || error === null) return "儲存失敗，請稍後再試";
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const message = "message" in error && typeof error.message === "string" ? error.message.trim() : "";
  if ((code === "PGRST204" || code === "42703") && message.includes("vat_refund")) {
    return "儲存失敗：公司主機尚未完成「本期退稅」欄位更新，請執行遠端更新並確認成功後再試。";
  }
  if (!message) return "儲存失敗，請稍後再試";
  return code ? `儲存失敗：${message}（${code}）` : message;
}
/** 單據上的匯款期限直接填寫，僅影響本次列印。 */
const BOX =
  "w-12 rounded-sm border-b-2 border-dashed border-destructive bg-destructive/10 px-1 text-center font-bold text-destructive outline-none placeholder:text-destructive/60 print:border-0 print:bg-transparent print:px-0";

export function RemittanceDeadline() {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 whitespace-nowrap text-destructive font-bold">
      <span>請在</span>
      <input
        aria-label="匯款期限月份"
        title="點這裡輸入月份"
        inputMode="numeric"
        maxLength={2}
        placeholder="OO"
        className={BOX}
        onChange={(e) => {
          e.target.value = e.target.value.replace(/\D/g, "");
        }}
      />
      <span>月</span>
      <input
        aria-label="匯款期限日期"
        title="點這裡輸入日期"
        inputMode="numeric"
        maxLength={2}
        placeholder="OO"
        className={BOX}
        onChange={(e) => {
          e.target.value = e.target.value.replace(/\D/g, "");
        }}
      />
      <span>日前匯款</span>
      <span className="ml-1 text-xs font-normal text-muted-foreground print:hidden">
        （點選 OO 直接輸入月、日）
      </span>
    </span>
  );
}

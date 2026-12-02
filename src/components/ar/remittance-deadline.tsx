/** 單據上的匯款期限直接填寫，僅影響本次列印。 */
export function RemittanceDeadline() {
  return (
    <span className="inline-flex items-baseline whitespace-nowrap text-destructive font-bold">
      請在
      <input aria-label="匯款期限月份" inputMode="numeric" maxLength={2} placeholder="OO" className="w-8 bg-transparent text-center text-inherit outline-none placeholder:text-destructive print:placeholder:text-destructive" onChange={(e) => { e.target.value = e.target.value.replace(/\D/g, ""); }} />
      月
      <input aria-label="匯款期限日期" inputMode="numeric" maxLength={2} placeholder="OO" className="w-8 bg-transparent text-center text-inherit outline-none placeholder:text-destructive print:placeholder:text-destructive" onChange={(e) => { e.target.value = e.target.value.replace(/\D/g, ""); }} />
      日前匯款
    </span>
  );
}
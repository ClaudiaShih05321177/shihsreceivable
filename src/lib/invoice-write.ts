/** New zero-refund invoices can rely on the DB default, including pre-refund hosts. */
export function vatRefundWrite(refund: number, creating: boolean): { vat_refund?: number } {
  return creating && refund === 0 ? {} : { vat_refund: refund };
}
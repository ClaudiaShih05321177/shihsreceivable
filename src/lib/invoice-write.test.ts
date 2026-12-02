import { describe, expect, it } from "vitest";
import { vatRefundWrite } from "./invoice-write";

describe("invoice refund writes", () => {
  it("does not require the refund column for a new invoice without a refund", () => {
    expect(vatRefundWrite(0, true)).toEqual({});
  });
  it("never drops an actual refund", () => {
    expect(vatRefundWrite(3000, true)).toEqual({ vat_refund: 3000 });
  });
  it("explicitly clears a saved refund when editing it to zero", () => {
    expect(vatRefundWrite(0, false)).toEqual({ vat_refund: 0 });
  });
});
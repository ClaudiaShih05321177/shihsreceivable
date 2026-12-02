import { describe, expect, it } from "vitest";
import { saveErrorMessage } from "./save-error";

describe("save error diagnostics", () => {
  it("retains the actual message and code from a plain database error", () => {
    const result = saveErrorMessage({ message: "permission denied for table invoices", code: "42501" });
    expect(result).toContain("permission denied for table invoices");
    expect(result).toContain("42501");
  });

  it("keeps local validation errors intact", () => {
    expect(saveErrorMessage(new Error("invalid date"))).toBe("invalid date");
  });

  it("does not throw for an unknown rejection", () => {
    expect(typeof saveErrorMessage(null)).toBe("string");
  });
});
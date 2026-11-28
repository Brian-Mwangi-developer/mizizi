import { describe, expect, it } from "vitest";
import { mask, toE164 } from "../src/lib/phone.js";

describe("toE164", () => {
  it("normalises Kenyan formats", () => {
    for (const n of ["0712345678", "0712 345 678", "254712345678", "+254712345678", "712345678"]) expect(toE164(n)).toBe("+254712345678");
    expect(toE164("0110123456")).toBe("+254110123456");
  });
  it("keeps other E.164 numbers and rejects the rest", () => {
    expect(toE164("+256701234567")).toBe("+256701234567");
    expect(toE164("jane@example.com")).toBeNull();
    expect(toE164("0612345678")).toBeNull();
    expect(toE164("")).toBeNull();
  });
  it("masks numbers for logs", () => expect(mask("+254722418903")).toBe("+254722···903"));
});

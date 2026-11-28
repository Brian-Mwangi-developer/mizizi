import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { statusFor } = await import("../whisp");

describe("Whisp verdict to plot status", () => {
  it("maps perennial-crop risk", () => {
    expect(statusFor("low")).toBe("clear");
    expect(statusFor("high")).toBe("flagged");
  });
  it("sends anything uncertain to a person, never to clear", () => {
    expect(statusFor("more_info_needed")).toBe("recheck");
    expect(statusFor("")).toBe("recheck");
    expect(statusFor("unknown")).toBe("recheck");
  });
});

import { describe, it, expect } from "vitest";
import { helpCenterUrl } from "@/lib/helpCenterUrl";

describe("helpCenterUrl", () => {
  it("builds an /errors/{CODE} article URL from an error code", () => {
    expect(helpCenterUrl("VAL_001")).toBe(
      "https://help.example.com/errors/VAL_001"
    );
  });

  it("returns the help center base URL when no code is given", () => {
    expect(helpCenterUrl()).toBe("https://help.example.com");
  });

  it("URL-encodes unexpected characters in the code", () => {
    expect(helpCenterUrl("VAL 001/x")).toBe(
      "https://help.example.com/errors/VAL%20001%2Fx"
    );
  });
});

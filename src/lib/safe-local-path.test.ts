import { describe, expect, it } from "vitest";
import { safeLocalPath } from "./safe-local-path";

describe("safeLocalPath", () => {
  it("keeps a normal local path, query and fragment", () => {
    expect(safeLocalPath("/me?tab=comments#recent")).toBe("/me?tab=comments#recent");
  });

  it.each([
    "https://attacker.example/",
    "//attacker.example/",
    "/\\attacker.example/",
    "/%2f%2fattacker.example/",
    "/%5cattacker.example/",
    "/\r\nLocation: https://attacker.example/",
  ])("rejects unsafe callback destination %s", (value) => {
    expect(safeLocalPath(value)).toBe("/");
  });

  it("uses an explicit safe fallback", () => {
    expect(safeLocalPath("//attacker.example", "/recipes")).toBe("/recipes");
  });
});

import { describe, expect, it } from "vitest";
import { isProductAvailable } from "./product-availability";

describe("quantity-tracked product availability", () => {
  it("keeps legacy untracked products controlled by the manual stock flag", () => {
    expect(isProductAvailable(true, null, 0)).toBe(true);
    expect(isProductAvailable(false, null, 0)).toBe(false);
  });

  it("hides sold-out stock without exposing exact remaining quantity", () => {
    expect(isProductAvailable(true, 5, 4)).toBe(true);
    expect(isProductAvailable(true, 5, 5)).toBe(false);
    expect(isProductAvailable(true, 0, 0)).toBe(false);
    expect(isProductAvailable(false, 5, 0)).toBe(false);
  });
});

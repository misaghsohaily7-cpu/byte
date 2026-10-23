import { describe, expect, it } from "vitest";
import { orderVerticals, PRIMARY_VERTICAL_ORDER, verticalPageHref } from "./vertical-routes";

describe("vertical navigation", () => {
  it("puts BYTE's five primary worlds first and keeps extra worlds afterward", () => {
    const input = ["health", "pastry", "bakery", "drinks", "coffee", "cooking", "tea"]
      .map((id) => ({ id }));

    expect(orderVerticals(input).map(({ id }) => id)).toEqual([
      ...PRIMARY_VERTICAL_ORDER,
      "health",
      "tea",
    ]);
  });

  it("uses a dedicated page for each vertical", () => {
    expect(verticalPageHref("coffee")).toBe("/worlds/coffee");
    expect(verticalPageHref("tea & herbs")).toBe("/worlds/tea%20%26%20herbs");
  });
});

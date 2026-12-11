import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots.txt rules", () => {
  it("allows public partner and member profiles without prefix collision from /partner or /me", () => {
    const config = robots();
    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    const primary = rules[0];

    expect(primary.allow).toEqual(expect.arrayContaining(["/", "/partners", "/members/"]));
    expect(primary.disallow).toEqual(
      expect.arrayContaining(["/me$", "/me/", "/partner$", "/partner/", "/admin$", "/admin/", "/api/", "/preview/"]),
    );
    expect(primary.disallow).not.toContain("/me");
    expect(primary.disallow).not.toContain("/partner");
  });
});

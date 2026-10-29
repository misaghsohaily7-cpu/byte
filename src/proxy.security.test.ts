import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

describe("API mutation origin guard", () => {
  it("rejects a cross-origin mutation before the route handler", async () => {
    const response = await proxy(new NextRequest("https://byte.food/api/me/profile", {
      method: "PATCH",
      headers: { origin: "https://attacker.example", host: "byte.food" },
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "cross_origin_request" });
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("accepts a same-origin mutation and rejects cross-site metadata without Origin", async () => {
    const allowed = await proxy(new NextRequest("https://byte.food/api/me/profile", {
      method: "PATCH",
      headers: { origin: "https://byte.food", host: "byte.food" },
    }));
    expect(allowed.status).toBe(200);

    const rejected = await proxy(new NextRequest("https://byte.food/api/me/profile", {
      method: "DELETE",
      headers: { "sec-fetch-site": "cross-site", host: "byte.food" },
    }));
    expect(rejected.status).toBe(403);
  });

  it("does not impose browser Origin checks on safe reads", async () => {
    const response = await proxy(new NextRequest("https://byte.food/api/me/profile", {
      method: "GET",
      headers: { origin: "https://attacker.example", host: "byte.food" },
    }));
    expect(response.status).toBe(200);
  });
});

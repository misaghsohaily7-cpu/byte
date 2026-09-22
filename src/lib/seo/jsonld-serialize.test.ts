/**
 * jsonld-serialize.test.ts — Rail 2 serialization hardening.
 *
 * Pins the one contract that protects ~19 <script type="application/ld+json">
 * blocks: "</script>" can never terminate the block, and a parsed-back
 * payload is byte-identical to the input object (the escaping is invisible
 * to any JSON consumer — Google's rich-results parser included).
 */
import { describe, expect, it } from "vitest";

import { serializeJsonLd } from "./jsonld";

describe("Rail 2 — serializeJsonLd", () => {
  it("normal object → valid JSON, parse-back is identity-equal", () => {
    const data = { "@context": "https://schema.org", "@type": "Recipe", name: "نان بربری" };
    const s = serializeJsonLd(data);
    expect(JSON.parse(s)).toEqual(data);
    expect(s).not.toContain("<");
  });

  it('a "<script>" in a string value has "<" escaped to \\u003C', () => {
    const s = serializeJsonLd({ name: '<script>alert(1)</script>' });
    // no raw "<" survives → the script block cannot be terminated
    expect(s).not.toContain("<");
    expect(s).toContain("\\u003C");
    // and the escaped payload parses back to the EXACT original string
    expect(JSON.parse(s).name).toBe('<script>alert(1)</script>');
  });

  it('a "</script>" closer is fully neutralized (the stored-XSS vector)', () => {
    const attack = '</script><script>alert(1)</script>';
    const s = serializeJsonLd({ name: attack });
    // no raw "<" remains → the earlier string cannot close the JSON-LD block
    expect(s).not.toMatch(/<\/script>/);
    // and it round-trips to the same value — the LD stays VALID for crawlers
    expect(JSON.parse(s).name).toBe(attack);
  });

  it("nested objects/arrays escape every string at every depth", () => {
    const s = serializeJsonLd({
      a: { b: { c: "<deep>", d: [{ e: "<nested>" }] } },
      list: ["<1>", "<2>"],
    });
    expect(s).not.toContain("<");
    const back = JSON.parse(s);
    expect(back.a.b.c).toBe("<deep>");
    expect(back.a.b.d[0].e).toBe("<nested>");
    expect(back.list).toEqual(["<1>", "<2>"]);
  });

  it("numbers/booleans/null are untouched (no string coercion)", () => {
    const s = serializeJsonLd({ kcal: 361, ok: true, none: null });
    expect(s).toContain('"kcal":361');
    expect(s).toContain('"ok":true');
    expect(s).toContain('"none":null');
    expect(JSON.parse(s)).toEqual({ kcal: 361, ok: true, none: null });
  });
});

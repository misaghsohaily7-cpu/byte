import { describe, expect, it } from "vitest";
import {
  ARTICLE_TYPES,
  articleTypeSearchText,
  getArticleTypeMeta,
  resolvePrimaryArticleType,
} from "./article-types";

describe("Article type taxonomy", () => {
  it("resolves known article type metadata by slug", () => {
    expect(getArticleTypeMeta("news")?.shortFa).toBe("اخبار");
    expect(getArticleTypeMeta("guide")?.shortFa).toBe("آموزشی");
    expect(getArticleTypeMeta("sponsored")?.shortFa).toBe("تبلیغاتی");
    expect(getArticleTypeMeta("video")?.shortFa).toBe("ویدیو");
    expect(getArticleTypeMeta("unknown")).toBeUndefined();
    expect(ARTICLE_TYPES.length).toBe(8);
  });

  it("prioritizes primary category badges cleanly when multiple type tags coexist", () => {
    expect(resolvePrimaryArticleType(["bread", "guide"])?.slug).toBe("guide");
    expect(resolvePrimaryArticleType(["guide", "news"])?.slug).toBe("news");
    expect(resolvePrimaryArticleType(["news", "sponsored"])?.slug).toBe("sponsored");
    expect(resolvePrimaryArticleType(["bread", "fermentation"])).toBeUndefined();
  });

  it("builds bilingual search synonyms across assigned article-type tags", () => {
    const syn = articleTypeSearchText(["sponsored", "guide"]);
    expect(syn).toContain("تبلیغاتی");
    expect(syn).toContain("رپورتاژ");
    expect(syn).toContain("آموزشی");
    expect(articleTypeSearchText(["bread"])).toBe("");
  });
});

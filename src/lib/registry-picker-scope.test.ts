import { describe, expect, it } from "vitest";
import { registryPickerScope } from "./registry-picker-scope";

describe("recipe author registry picker scope", () => {
  it("does not restrict administrator pickers", () => {
    expect(registryPickerScope()).toEqual({ recipes: undefined, articles: undefined, products: undefined });
  });

  it("limits authors to approved public content and their own recipe drafts", () => {
    expect(registryPickerScope("author-1")).toEqual({
      recipes: {
        OR: [
          {
            published: true,
            approvalStatus: "approved",
            OR: [{ statusFa: "published" }, { statusEn: "published" }],
          },
          { authorId: "author-1" },
        ],
      },
      articles: { published: true, OR: [{ statusFa: "published" }, { statusEn: "published" }] },
      products: {
        published: true,
        approvalStatus: "approved",
        OR: [{ statusFa: "published" }, { statusEn: "published" }],
      },
    });
  });
});

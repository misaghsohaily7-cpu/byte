import { describe, expect, it } from "vitest";
import { extractFirstVideoUrl, parseVideoEmbed } from "./video-embeds";

describe("Video embed URL parser", () => {
  it("parses standard YouTube watch, short, shorts, and embed links cleanly", () => {
    expect(parseVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({
      platform: "youtube",
      id: "dQw4w9WgXcQ",
      watchUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      aspect: "16/9",
      thumbnailUrl: "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    });

    expect(parseVideoEmbed("https://youtu.be/dQw4w9WgXcQ")?.embedUrl).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );

    const short = parseVideoEmbed("https://youtube.com/shorts/abc123_XYZ");
    expect(short?.aspect).toBe("9/16");
    expect(short?.watchUrl).toBe("https://www.youtube.com/shorts/abc123_XYZ");
  });

  it("parses Aparat /v/ and embed URLs cleanly", () => {
    expect(parseVideoEmbed("https://www.aparat.com/v/xYz91Ab")).toEqual({
      platform: "aparat",
      id: "xYz91Ab",
      watchUrl: "https://www.aparat.com/v/xYz91Ab",
      embedUrl: "https://www.aparat.com/video/video/embed/videohash/xYz91Ab/vt/frame",
      aspect: "16/9",
    });

    expect(
      parseVideoEmbed("https://www.aparat.com/video/video/embed/videohash/kLm32Qr/vt/frame")?.id,
    ).toBe("kLm32Qr");
  });

  it("parses Instagram reels, posts, and IGTV URLs", () => {
    const reel = parseVideoEmbed("https://www.instagram.com/reels/C8AbCdEf123/");
    expect(reel).toEqual({
      platform: "instagram",
      id: "C8AbCdEf123",
      watchUrl: "https://www.instagram.com/reel/C8AbCdEf123/",
      embedUrl: "https://www.instagram.com/reel/C8AbCdEf123/embed/",
      aspect: "9/16",
    });

    const post = parseVideoEmbed("https://instagram.com/p/C9XyZ12345/");
    expect(post?.aspect).toBe("16/9");
    expect(post?.embedUrl).toBe("https://www.instagram.com/p/C9XyZ12345/embed/");
  });

  it("rejects javascript:, unknown domains, and malformed URLs", () => {
    expect(parseVideoEmbed("javascript:alert(1)")).toBeNull();
    expect(parseVideoEmbed("https://evil.example.com/v/abc123")).toBeNull();
    expect(parseVideoEmbed("not a url")).toBeNull();
    expect(parseVideoEmbed("")).toBeNull();
  });

  it("parses direct self-hosted /uploads/ and https MP4/WebM URLs while blocking traversal", () => {
    expect(parseVideoEmbed("/uploads/20261212-abcdef1234567890.mp4")).toEqual({
      platform: "direct",
      id: "20261212-abcdef1234567890.mp4",
      watchUrl: "/uploads/20261212-abcdef1234567890.mp4",
      embedUrl: "/uploads/20261212-abcdef1234567890.mp4",
      aspect: "16/9",
    });

    expect(parseVideoEmbed("https://cdn.byte.food/videos/demo.webm?v=1")?.platform).toBe("direct");
    expect(parseVideoEmbed("/uploads/../etc/passwd.mp4")).toBeNull();
    expect(parseVideoEmbed("javascript:alert(1).mp4")).toBeNull();
  });

  it("extracts the first valid video URL from ArticleBlocks", () => {
    expect(
      extractFirstVideoUrl([
        { type: "paragraph", text: "مقدمه" },
        { type: "video", url: "https://evil.example.com/bad" },
        { type: "video", url: "https://www.aparat.com/v/demoHash1" },
      ]),
    ).toBe("https://www.aparat.com/v/demoHash1");
  });
});

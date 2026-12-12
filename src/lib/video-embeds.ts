import type { ArticleBlock } from "@/data/types";

export type VideoPlatform = "youtube" | "instagram" | "aparat" | "direct";

export type ParsedVideoEmbed = {
  platform: VideoPlatform;
  id: string;
  watchUrl: string;
  embedUrl: string;
  aspect: "16/9" | "9/16";
  thumbnailUrl?: string;
};

export const VIDEO_PLATFORM_LABELS: Record<VideoPlatform, { fa: string; en: string }> = {
  youtube: { fa: "یوتیوب", en: "YouTube" },
  instagram: { fa: "اینستاگرام", en: "Instagram" },
  aparat: { fa: "آپارات", en: "Aparat" },
  direct: { fa: "آپلود بایت", en: "BYTE Video" },
};

export const VIDEO_LINE_RE = /^@video\(([^)\s]+)\)$/;

const SAFE_ID_RE = /^[A-Za-z0-9_-]{3,40}$/;
const LOCAL_VIDEO_PATH_RE = /^\/uploads\/([A-Za-z0-9][A-Za-z0-9._-]*\.(?:mp4|webm|mov))$/i;
const DIRECT_VIDEO_PATH_RE = /\.(?:mp4|webm|mov)$/i;

function cleanHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
}

/**
 * Safely parses YouTube, Instagram, Aparat, and direct self-hosted MP4/WebM/MOV URLs.
 * Rejects malformed URLs, path traversal, non-HTTP(S) schemes, and unrecognised hosts.
 */
export function parseVideoEmbed(rawUrl: string | null | undefined): ParsedVideoEmbed | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  const localMatch = LOCAL_VIDEO_PATH_RE.exec(trimmed);
  if (localMatch && !trimmed.includes("..")) {
    return {
      platform: "direct",
      id: localMatch[1],
      watchUrl: trimmed,
      embedUrl: trimmed,
      aspect: "16/9",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (
    parsed.protocol === "https:" &&
    !parsed.pathname.includes("..") &&
    DIRECT_VIDEO_PATH_RE.test(parsed.pathname)
  ) {
    const filename = parsed.pathname.split("/").filter(Boolean).pop() ?? "video";
    return {
      platform: "direct",
      id: filename,
      watchUrl: trimmed,
      embedUrl: trimmed,
      aspect: "16/9",
    };
  }

  const host = cleanHost(parsed.hostname);
  const segments = parsed.pathname.split("/").filter(Boolean);

  // YouTube
  if (host === "youtu.be" && segments[0] && SAFE_ID_RE.test(segments[0])) {
    const id = segments[0];
    return {
      platform: "youtube",
      id,
      watchUrl: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      aspect: "16/9",
      thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    };
  }

  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const vParam = parsed.searchParams.get("v")?.trim();
    if (segments[0] === "watch" && vParam && SAFE_ID_RE.test(vParam)) {
      return {
        platform: "youtube",
        id: vParam,
        watchUrl: `https://www.youtube.com/watch?v=${vParam}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${vParam}`,
        aspect: "16/9",
        thumbnailUrl: `https://img.youtube.com/vi/${vParam}/hqdefault.jpg`,
      };
    }
    if (segments[0] === "shorts" && segments[1] && SAFE_ID_RE.test(segments[1])) {
      const id = segments[1];
      return {
        platform: "youtube",
        id,
        watchUrl: `https://www.youtube.com/shorts/${id}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        aspect: "9/16",
        thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
      };
    }
    if (segments[0] === "embed" && segments[1] && SAFE_ID_RE.test(segments[1])) {
      const id = segments[1];
      return {
        platform: "youtube",
        id,
        watchUrl: `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        aspect: "16/9",
        thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
      };
    }
  }

  // Aparat: /v/<hash> or /video/video/embed/videohash/<hash>/vt/frame
  if (host === "aparat.com") {
    if (segments[0] === "v" && segments[1] && SAFE_ID_RE.test(segments[1])) {
      const hash = segments[1];
      return {
        platform: "aparat",
        id: hash,
        watchUrl: `https://www.aparat.com/v/${hash}`,
        embedUrl: `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`,
        aspect: "16/9",
      };
    }
    const videohashIdx = segments.indexOf("videohash");
    const hash = videohashIdx >= 0 ? segments[videohashIdx + 1] : undefined;
    if (hash && SAFE_ID_RE.test(hash)) {
      return {
        platform: "aparat",
        id: hash,
        watchUrl: `https://www.aparat.com/v/${hash}`,
        embedUrl: `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`,
        aspect: "16/9",
      };
    }
  }

  // Instagram: /reel/<code>, /reels/<code>, /p/<code>, /tv/<code>
  if (host === "instagram.com" && segments.length >= 2) {
    const rawKind = segments[0];
    const code = segments[1];
    if (
      (rawKind === "reel" || rawKind === "reels" || rawKind === "p" || rawKind === "tv") &&
      SAFE_ID_RE.test(code)
    ) {
      const kind = rawKind === "reels" ? "reel" : rawKind;
      return {
        platform: "instagram",
        id: code,
        watchUrl: `https://www.instagram.com/${kind}/${code}/`,
        embedUrl: `https://www.instagram.com/${kind}/${code}/embed/`,
        aspect: kind === "reel" ? "9/16" : "16/9",
      };
    }
  }

  return null;
}

/**
 * Extracts the first valid embeddable video URL from an ArticleBlock array.
 */
export function extractFirstVideoUrl(blocks: readonly ArticleBlock[] | undefined): string | null {
  if (!blocks) return null;
  for (const block of blocks) {
    if (block.type === "video" && parseVideoEmbed(block.url)) {
      return block.url;
    }
  }
  return null;
}

/**
 * Extracts raw @video(...) URL from plain text article body (admin helper).
 */
export function extractVideoUrlFromText(text: string): string {
  for (const chunk of text.split(/\n{2,}/)) {
    const trimmed = chunk.trim();
    const m = VIDEO_LINE_RE.exec(trimmed);
    if (m && trimmed === m[0]) return m[1];
  }
  return "";
}

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
]);

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const PATH_ID_REGEX = /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/;

/**
 * Extracts and validates an 11-character YouTube video ID from a trusted YouTube URL.
 * Rejects non-YouTube domains and non-HTTP(S) protocols such as `javascript:` or `data:`.
 */
export function extractYoutubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidate: string | null = null;

  if (host === "youtu.be") {
    const firstSegment = parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
    candidate = firstSegment;
  } else {
    const pathMatch = PATH_ID_REGEX.exec(parsed.pathname);
    if (pathMatch) {
      candidate = pathMatch[1] ?? null;
    } else if (
      parsed.pathname === "/watch" ||
      parsed.pathname === "/watch/" ||
      parsed.pathname === "/"
    ) {
      candidate = parsed.searchParams.get("v");
    }
  }

  if (!candidate || !YOUTUBE_ID_REGEX.test(candidate)) {
    return null;
  }

  return candidate;
}

/**
 * Builds a privacy-enhanced YouTube embed URL for a validated video ID.
 */
export function toYoutubeEmbedUrl(videoId: string): string {
  if (!YOUTUBE_ID_REGEX.test(videoId)) {
    throw new Error("Invalid YouTube video ID");
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

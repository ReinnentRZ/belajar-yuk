import { describe, expect, it } from "vitest";
import { extractYoutubeVideoId, toYoutubeEmbedUrl } from "@/lib/youtube";

describe("extractYoutubeVideoId", () => {
  it("parses watch, youtu.be, embed, and shorts URLs", () => {
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(extractYoutubeVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42s")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(extractYoutubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=xyz")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(extractYoutubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(
      extractYoutubeVideoId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
  });

  it("rejects non-YouTube domains, invalid protocols, and javascript payloads", () => {
    expect(extractYoutubeVideoId("javascript:alert(1)")).toBeNull();
    expect(extractYoutubeVideoId("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(
      extractYoutubeVideoId("https://evil.example.com/watch?v=dQw4w9WgXcQ"),
    ).toBeNull();
    expect(
      extractYoutubeVideoId("https://evil.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBeNull();
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=too_short")).toBeNull();
    expect(extractYoutubeVideoId("not-a-url")).toBeNull();
    expect(extractYoutubeVideoId("")).toBeNull();
  });
});

describe("toYoutubeEmbedUrl", () => {
  it("builds a youtube-nocookie embed URL for valid IDs and rejects invalid IDs", () => {
    expect(toYoutubeEmbedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(() => toYoutubeEmbedUrl("../evil")).toThrow();
  });
});

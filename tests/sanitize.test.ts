import { describe, expect, it } from "vitest";
import { renderSafeLessonHtml } from "@/lib/sanitize";

describe("renderSafeLessonHtml", () => {
  it("escapes script tags and inline handlers while rendering safe headings, lists, and emphasis", () => {
    const html = renderSafeLessonHtml(
      "# Bab 1\n## Subbab\n### Detail\n<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n**Penting** dan *miring*\n\n- Poin 1\n- Poin 2",
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("<h1>Bab 1</h1>");
    expect(html).toContain("<h2>Subbab</h2>");
    expect(html).toContain("<h3>Detail</h3>");
    expect(html).toContain("<strong>Penting</strong>");
    expect(html).toContain("<em>miring</em>");
    expect(html).toContain("<ul><li>Poin 1</li><li>Poin 2</li></ul>");
  });

  it("allows https/http markdown links and blocks javascript: or data: link injection", () => {
    const safeHtml = renderSafeLessonHtml(
      "Baca [Dokumentasi](https://example.com/docs?a=1&b=2) sekarang.",
    );
    expect(safeHtml).toContain(
      '<a href="https://example.com/docs?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Dokumentasi</a>',
    );

    const xssHtml = renderSafeLessonHtml(
      "Jangan klik [jebakan](javascript:alert(1)) atau [data](data:text/html,xss) atau [caps](JAVASCRIPT:alert(2)).",
    );
    expect(xssHtml).not.toContain("<a ");
    expect(xssHtml).not.toContain("href=");
    expect(xssHtml).toContain("[jebakan](javascript:alert(1))");
  });

  it("returns empty string for blank input", () => {
    expect(renderSafeLessonHtml("")).toBe("");
    expect(renderSafeLessonHtml("   \n  ")).toBe("");
  });
});

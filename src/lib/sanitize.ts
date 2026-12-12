const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

function unescapeBasicEntitiesForUrl(escapedUrl: string): string {
  return escapedUrl
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function toSafeHttpHref(escapedUrl: string): string | null {
  const rawCandidate = unescapeBasicEntitiesForUrl(escapedUrl).trim();
  if (!rawCandidate || /[\s"'<>]/.test(rawCandidate)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawCandidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  return escapeHtml(parsed.toString());
}

function formatInlineMarkdown(escapedText: string): string {
  const linkTokens: string[] = [];

  // Replace safe markdown links with null-byte placeholders first so URL characters
  // (such as `*`) cannot interact with bold/italic formatting passes.
  const withPlaceholders = escapedText.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (fullMatch, label: string, url: string) => {
      const safeHref = toSafeHttpHref(url);
      if (!safeHref) {
        return fullMatch;
      }

      const formattedLabel = applyEmphasis(label);
      const tokenIndex = linkTokens.length;
      linkTokens.push(
        `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${formattedLabel}</a>`,
      );
      return `\u0000LINK_${tokenIndex}\u0000`;
    },
  );

  const emphasized = applyEmphasis(withPlaceholders);

  return emphasized.replace(/\u0000LINK_(\d+)\u0000/g, (_m, idxStr: string) => {
    const idx = Number(idxStr);
    return linkTokens[idx] ?? "";
  });
}

function applyEmphasis(text: string): string {
  return text
    .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+?)\*/g, "<em>$1</em>");
}

/**
 * Escapes raw HTML first and then renders a safe markdown subset
 * (`#`/`##`/`###`, `**bold**`, `*italic*`, `- list`, `http(s)` links, paragraphs, and line breaks).
 */
export function renderSafeLessonHtml(rawText: string): string {
  const sanitizedInput = rawText
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();

  if (!sanitizedInput) {
    return "";
  }

  const escaped = escapeHtml(sanitizedInput);
  const lines = escaped.split("\n");
  const blocks: string[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) {
      return;
    }
    blocks.push(
      `<p>${paragraphLines.map((line) => formatInlineMarkdown(line)).join("<br />")}</p>`,
    );
    paragraphLines = [];
  };

  const flushList = () => {
    if (listItems.length === 0) {
      return;
    }
    blocks.push(
      `<ul>${listItems.map((item) => `<li>${formatInlineMarkdown(item)}</li>`).join("")}</ul>`,
    );
    listItems = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1]?.length ?? 1;
      const content = headingMatch[2] ?? "";
      blocks.push(`<h${level}>${formatInlineMarkdown(content)}</h${level}>`);
      continue;
    }

    const listMatch = /^-\s+(.+)$/.exec(trimmed);
    if (listMatch) {
      flushParagraph();
      listItems.push(listMatch[1] ?? "");
      continue;
    }

    flushList();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushList();

  return blocks.join("\n");
}

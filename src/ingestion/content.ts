import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import type { ArticleText, RssItem } from "./types";

const MIN_ENTITY_WORDS = Math.max(
  1,
  Number(process.env.ARTICLE_MIN_WORD_COUNT) || 120,
);
const FETCH_TIMEOUT_MS = 15_000;

export function htmlToText(html: string): string {
  if (!html) return "";
  const { document } = parseHTML(`<html><body>${html}</body></html>`);
  for (const node of document.querySelectorAll(
    "script, style, noscript, svg",
  )) {
    node.remove();
  }
  for (const node of document.querySelectorAll("br")) {
    node.replaceWith(document.createTextNode("\n"));
  }
  for (const node of document.querySelectorAll(
    "p, div, li, h1, h2, h3, blockquote",
  )) {
    node.append(document.createTextNode("\n"));
  }
  return (document.body?.textContent ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

export function hasEnoughText(text: string): boolean {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
  return words.length >= MIN_ENTITY_WORDS;
}

function readMeta(document: Document, selector: string): string | null {
  return (
    document.querySelector(selector)?.getAttribute("content")?.trim() || null
  );
}

function pageDate(document: Document): Date | null {
  const raw =
    readMeta(document, 'meta[property="article:published_time"]') ??
    readMeta(document, 'meta[name="date"]') ??
    document.querySelector("time[datetime]")?.getAttribute("datetime") ??
    "";
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function rssDescription(item: RssItem): ArticleText | null {
  const text = htmlToText(item.description);
  if (!hasEnoughText(text)) return null;
  return {
    text,
    title: item.title || null,
    byline: item.author,
    excerpt: text.slice(0, 1200),
    language: null,
    imageUrl: item.imageUrl,
    publishedAt: item.publishedAt,
    source: "rss-description",
  };
}

async function readabilityText(item: RssItem): Promise<ArticleText> {
  const response = await fetch(item.url, {
    headers: {
      "User-Agent":
        "UnearthNewsIngestion/0.1 (article metadata and topic processing)",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: "follow",
  });

  if (!response.ok)
    throw new Error(`Article fetch failed with HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml+xml")
  ) {
    throw new Error(
      `Article URL returned unsupported content type: ${contentType || "unknown"}`,
    );
  }

  const html = await response.text();
  if (html.length > 5_000_000)
    throw new Error("Article HTML exceeds 5 MB limit");

  const { document } = parseHTML(html);
  const parsed = new Readability(document).parse();
  const text = (parsed?.textContent ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!parsed || !hasEnoughText(text)) {
    throw new Error("Readability could not extract enough article text");
  }

  const imageUrl =
    readMeta(document, 'meta[property="og:image"]') ??
    readMeta(document, 'meta[name="twitter:image"]') ??
    item.imageUrl;
  const language = document.documentElement.getAttribute("lang") ?? null;

  return {
    text,
    title: parsed.title || item.title || null,
    byline: parsed.byline || item.author,
    excerpt: parsed.excerpt || item.description || null,
    language,
    imageUrl,
    publishedAt: pageDate(document) ?? item.publishedAt,
    source: "readability",
  };
}

export async function resolveArticleText(item: RssItem): Promise<ArticleText> {
  const fromFeed = rssDescription(item);
  if (fromFeed) return fromFeed;
  return readabilityText(item);
}

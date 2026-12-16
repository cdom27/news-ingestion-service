import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { RssItem } from "./types";

type XmlRecord = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) =>
    name === "item" || name === "category" || name === "enclosure",
});

function asArray(value: unknown): unknown[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (!value || typeof value !== "object") return "";
  const record = value as XmlRecord;
  return text(record["#text"] ?? record["__cdata"] ?? record["#cdata"] ?? "");
}

function absoluteHttpUrl(value: string, baseUrl: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function articleUrl(item: XmlRecord, baseUrl: string): string | null {
  const link = absoluteHttpUrl(text(item.link), baseUrl);
  if (link) return link;

  const guid = item.guid;
  const guidText = text(guid);
  const isPermalink =
    typeof guid === "object" && guid !== null
      ? (guid as XmlRecord)["@_isPermaLink"] !== "false"
      : true;
  return isPermalink ? absoluteHttpUrl(guidText, baseUrl) : null;
}

function parsePublishedAt(value: unknown): Date | null {
  const dateText = text(value);
  if (!dateText) return null;
  const date = new Date(dateText);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseRss2(xml: string, feedUrl: string): RssItem[] {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    const message = "err" in validation ? validation.err.msg : "Invalid XML";
    throw new Error(`Invalid RSS XML: ${message}`);
  }

  const parsed = parser.parse(xml) as XmlRecord;
  const channel = (parsed.rss as XmlRecord | undefined)?.channel;
  if (!channel || typeof channel !== "object") {
    throw new Error("Feed is not RSS 2.0 (missing rss.channel)");
  }

  return asArray((channel as XmlRecord).item)
    .filter((item): item is XmlRecord =>
      Boolean(item && typeof item === "object"),
    )
    .map((item) => {
      const url = articleUrl(item, feedUrl);
      const guid = text(item.guid);
      const enclosure = asArray(item.enclosure).find(
        (entry) => entry && typeof entry === "object",
      ) as XmlRecord | undefined;
      const enclosureType = text(enclosure?.["@_type"]);
      const enclosureUrl = text(enclosure?.["@_url"]);
      const imageUrl = enclosureType.startsWith("image/")
        ? absoluteHttpUrl(enclosureUrl, feedUrl)
        : null;

      return {
        externalId: guid || url || "",
        url: url ?? "",
        title: text(item.title),
        description: text(item.description),
        author: text(item.author) || null,
        publishedAt: parsePublishedAt(item.pubDate),
        categories: asArray(item.category).map(text).filter(Boolean),
        imageUrl,
        rawFields: item,
      } satisfies RssItem;
    });
}

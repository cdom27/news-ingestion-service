import type { RssItem } from "./types";

export type CheckContext = { feedUrl: string; sourceName: string };
export type ItemDecision = { skip?: boolean; reason?: string };
export type RssItemCheck = (
  item: RssItem,
  context: CheckContext,
) => ItemDecision | Promise<ItemDecision>;

// Add reusable RSS extension checks here as new feed fields are encountered.
// Inspect item.rawFields for extension tags/attributes. Checks run for each item;
// each check should act only when its relevant field exists.
export const rssItemChecks: RssItemCheck[] = [];

export async function runRssItemChecks(item: RssItem, context: CheckContext) {
  for (const check of rssItemChecks) {
    const decision = await check(item, context);
    if (decision.skip) return decision;
  }
  return {};
}

import { desc, eq } from "drizzle-orm";
import { db } from "../db/client";
import {
  articles,
  entityExtractionRuns,
  ingestionItems,
  ingestionRuns,
  ingestionSources,
  sources,
} from "../db/schema";
import { resolveArticleText } from "./content";
import { extractArticleEntities } from "./entities";
import { parseRss2 } from "./rss";
import { runRssItemChecks } from "./checks";

let activeRun = false;

export function isIngestionRunning() {
  return activeRun;
}

function normalizeArticleUrl(raw: string) {
  const url = new URL(raw);
  url.protocol = url.protocol.toLowerCase();
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  url.hash = "";
  url.search = "";
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  return url.toString();
}

async function fetchFeed(source: typeof ingestionSources.$inferSelect) {
  const headers = new Headers({
    Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
  });
  if (source.etag) headers.set("If-None-Match", source.etag);
  if (source.lastModified)
    headers.set("If-Modified-Since", source.lastModified);
  const response = await fetch(source.feedUrl, {
    headers,
    signal: AbortSignal.timeout(
      Number(process.env.RSS_FETCH_TIMEOUT_MS) || 20_000,
    ),
    redirect: "follow",
  });
  if (response.status === 304)
    return {
      notModified: true as const,
      items: [],
      etag: source.etag,
      lastModified: source.lastModified,
    };
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
  const xml = await response.text();
  if (xml.length > 10_000_000) throw new Error("RSS feed exceeds 10 MB limit");
  return {
    notModified: false as const,
    items: parseRss2(xml, source.feedUrl),
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
  };
}

async function getOrCreateArticleSource(
  feed: typeof ingestionSources.$inferSelect,
) {
  const host = new URL(feed.websiteUrl).hostname.replace(/^www\./, "");
  const [existing] = await db
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.slug, host))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(sources)
    .values({
      name: feed.name,
      url: feed.websiteUrl,
      slug: host,
      country: "US",
      mediaType: "digital",
    })
    .onConflictDoNothing()
    .returning({ id: sources.id });
  if (created) return created.id;
  const [byUrl] = await db
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, feed.websiteUrl))
    .limit(1);
  if (!byUrl)
    throw new Error(`Could not create article source for ${feed.name}`);
  return byUrl.id;
}

async function processOneItem(
  item: ReturnType<typeof parseRss2>[number],
  feed: typeof ingestionSources.$inferSelect,
  sourceId: string,
  runId: string,
  index: number,
) {
  const url = item.url ? normalizeArticleUrl(item.url) : "";
  const externalId = item.externalId || url || `item-${index}`;
  const [tracked] = await db
    .insert(ingestionItems)
    .values({
      runId,
      ingestionSourceId: feed.id,
      externalId,
      articleUrl: url,
      title: item.title || "Untitled feed item",
      publishedAt: item.publishedAt,
      status: "queued",
      metadata: { categories: item.categories },
    })
    .onConflictDoNothing()
    .returning({ id: ingestionItems.id });
  if (!tracked) return { status: "duplicate" as const };

  try {
    if (!url || !item.title)
      throw new Error("RSS item is missing its article URL or title");
    const decision = await runRssItemChecks(item, {
      feedUrl: feed.feedUrl,
      sourceName: feed.name,
    });
    if (decision.skip) {
      await db
        .update(ingestionItems)
        .set({
          status: "skipped",
          error: decision.reason ?? "Skipped by RSS item check",
          completedAt: new Date(),
        })
        .where(eq(ingestionItems.id, tracked.id));
      return { status: "skipped" as const };
    }

    await db
      .update(ingestionItems)
      .set({ status: "fetching" })
      .where(eq(ingestionItems.id, tracked.id));
    const [existingArticle] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.url, url))
      .limit(1);
    if (existingArticle) {
      await db
        .update(ingestionItems)
        .set({
          status: "duplicate",
          articleId: existingArticle.id,
          completedAt: new Date(),
        })
        .where(eq(ingestionItems.id, tracked.id));
      return { status: "duplicate" as const };
    }

    const content = await resolveArticleText(item);
    const [article] = await db
      .insert(articles)
      .values({
        sourceId,
        url,
        title: content.title || item.title,
        language: content.language || "en",
        byline: content.byline || "",
        excerpt: content.excerpt || "",
        textContent: content.text,
        publishedTime: content.publishedAt ?? item.publishedAt ?? new Date(),
        publishedTimeIsKnown: Boolean(content.publishedAt ?? item.publishedAt),
        thumbnailUrl: content.imageUrl,
      })
      .onConflictDoNothing({ target: articles.url })
      .returning({
        id: articles.id,
        title: articles.title,
        textContent: articles.textContent,
      });
    if (!article) {
      const [duplicate] = await db
        .select({ id: articles.id })
        .from(articles)
        .where(eq(articles.url, url))
        .limit(1);
      await db
        .update(ingestionItems)
        .set({
          status: "duplicate",
          articleId: duplicate?.id ?? null,
          textSource: content.source,
          completedAt: new Date(),
        })
        .where(eq(ingestionItems.id, tracked.id));
      return { status: "duplicate" as const };
    }

    await db
      .update(ingestionItems)
      .set({
        status: "stored",
        articleId: article.id,
        textSource: content.source,
        completedAt: new Date(),
      })
      .where(eq(ingestionItems.id, tracked.id));
    try {
      await extractArticleEntities(article);
      return { status: "stored" as const, entityStatus: "completed" as const };
    } catch (error) {
      console.error(
        `Entity extraction failed for article ${article.id}:`,
        error,
      );
      return { status: "stored" as const, entityStatus: "failed" as const };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(ingestionItems)
      .set({ status: "failed", error: message, completedAt: new Date() })
      .where(eq(ingestionItems.id, tracked.id));
    return { status: "failed" as const };
  }
}

export async function startIngestionRun() {
  if (activeRun) return false;
  activeRun = true;
  try {
    const [run] = await db
      .insert(ingestionRuns)
      .values({ status: "running", startedAt: new Date() })
      .returning({ id: ingestionRuns.id });
    void executeRun(run.id).finally(() => {
      activeRun = false;
    });
    return true;
  } catch (error) {
    activeRun = false;
    throw error;
  }
}

async function executeRun(runId: string) {
  const counts = {
    feedsAttempted: 0,
    feedsSucceeded: 0,
    itemsDiscovered: 0,
    articlesStored: 0,
    duplicates: 0,
    itemsSkipped: 0,
    itemsFailed: 0,
    entitiesCompleted: 0,
    entitiesFailed: 0,
  };
  try {
    const feeds = await db
      .select()
      .from(ingestionSources)
      .where(eq(ingestionSources.enabled, true));
    for (const feed of feeds) {
      counts.feedsAttempted++;
      try {
        const fetched = await fetchFeed(feed);
        await db
          .update(ingestionSources)
          .set({
            etag: fetched.etag ?? feed.etag,
            lastModified: fetched.lastModified ?? feed.lastModified,
            lastFetchedAt: new Date(),
            lastSuccessAt: new Date(),
            lastError: null,
            updatedAt: new Date(),
          })
          .where(eq(ingestionSources.id, feed.id));
        counts.feedsSucceeded++;
        counts.itemsDiscovered += fetched.items.length;
        if (fetched.notModified) continue;
        const sourceId = await getOrCreateArticleSource(feed);
        for (const [index, item] of fetched.items.entries()) {
          const result = await processOneItem(
            item,
            feed,
            sourceId,
            runId,
            index,
          );
          if (result.status === "stored") counts.articlesStored++;
          if (result.status === "duplicate") counts.duplicates++;
          if (result.status === "skipped") counts.itemsSkipped++;
          if (result.status === "failed") counts.itemsFailed++;
          if ("entityStatus" in result && result.entityStatus === "completed")
            counts.entitiesCompleted++;
          if ("entityStatus" in result && result.entityStatus === "failed")
            counts.entitiesFailed++;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await db
          .update(ingestionSources)
          .set({
            lastFetchedAt: new Date(),
            lastError: message,
            updatedAt: new Date(),
          })
          .where(eq(ingestionSources.id, feed.id));
        console.error(`Feed ingestion failed for ${feed.name}:`, error);
      }
    }
    await db
      .update(ingestionRuns)
      .set({ ...counts, status: "completed", completedAt: new Date() })
      .where(eq(ingestionRuns.id, runId));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(ingestionRuns)
      .set({
        ...counts,
        status: "failed",
        error: message,
        completedAt: new Date(),
      })
      .where(eq(ingestionRuns.id, runId));
  }
}

export async function loadDashboardData() {
  const [feeds, runs, items] = await Promise.all([
    db.select().from(ingestionSources).orderBy(desc(ingestionSources.name)),
    db
      .select()
      .from(ingestionRuns)
      .orderBy(desc(ingestionRuns.createdAt))
      .limit(10),
    db
      .select({
        id: ingestionItems.id,
        title: ingestionItems.title,
        url: ingestionItems.articleUrl,
        status: ingestionItems.status,
        textSource: ingestionItems.textSource,
        error: ingestionItems.error,
        createdAt: ingestionItems.createdAt,
        sourceName: ingestionSources.name,
        articleId: ingestionItems.articleId,
        entityStatus: entityExtractionRuns.status,
        runId: ingestionItems.runId,
      })
      .from(ingestionItems)
      .innerJoin(
        ingestionSources,
        eq(ingestionItems.ingestionSourceId, ingestionSources.id),
      )
      .leftJoin(
        entityExtractionRuns,
        eq(ingestionItems.articleId, entityExtractionRuns.articleId),
      )
      .orderBy(desc(ingestionItems.createdAt))
      .limit(75),
  ]);
  return { feeds, runs, items, running: activeRun };
}

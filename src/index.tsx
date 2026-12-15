import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import { db } from "./db/client";
import { articles, sources } from "./db/schema";
import { LandingView } from "./views/landing";

const app = new Hono();

app.get("/styles.css", async (c) => {
  const stylesheet = await readFile(
    new URL("../public/styles.css", import.meta.url),
    "utf8",
  );

  return c.body(stylesheet, 200, {
    "Content-Type": "text/css; charset=utf-8",
    "Cache-Control": "no-cache",
  });
});

app.get("/", async (c) => {
  let latestArticles: {
    id: string;
    title: string;
    url: string;
    sourceName: string;
    publishedTime: Date;
  }[] = [];
  let hasDatabaseError = false;

  try {
    latestArticles = await db
      .select({
        id: articles.id,
        title: articles.title,
        url: articles.url,
        sourceName: sources.name,
        publishedTime: articles.publishedTime,
      })
      .from(articles)
      .innerJoin(sources, eq(articles.sourceId, sources.id))
      .orderBy(desc(articles.publishedTime), desc(articles.createdAt))
      .limit(3);
  } catch (error) {
    console.error("Unable to load the latest articles from Postgres:", error);
    hasDatabaseError = true;
  }

  return c.html(
    <LandingView
      latestArticles={latestArticles}
      hasDatabaseError={hasDatabaseError}
    />,
  );
});

export default app;

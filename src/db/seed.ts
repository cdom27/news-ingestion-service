import { db } from "./client";
import { ingestionSources } from "./schema";

const initialFeeds = [
  {
    name: "NBC News",
    feedUrl: "https://feeds.nbcnews.com/nbcnews/public/news",
    websiteUrl: "https://www.nbcnews.com",
  },
  {
    name: "Times of San Diego",
    feedUrl: "https://timesofsandiego.com/feed/",
    websiteUrl: "https://timesofsandiego.com",
  },
];

await db.insert(ingestionSources).values(initialFeeds).onConflictDoNothing({
  target: ingestionSources.feedUrl,
});

console.log(`Seeded ${initialFeeds.length} initial RSS sources.`);
process.exit(0);

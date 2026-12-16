export type RssItem = {
  externalId: string;
  url: string;
  title: string;
  description: string;
  author: string | null;
  publishedAt: Date | null;
  categories: string[];
  imageUrl: string | null;
  rawFields: Record<string, unknown>;
};

export type ArticleText = {
  text: string;
  title: string | null;
  byline: string | null;
  excerpt: string | null;
  language: string | null;
  imageUrl: string | null;
  publishedAt: Date | null;
  source: "rss-description" | "readability";
};

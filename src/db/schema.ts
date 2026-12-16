import { relations, sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// These tables mirror Unearth's transfer-compatible article/entity columns.
export const sources = pgTable("sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  slug: text("slug").notNull(),
  bias: varchar("bias", { length: 50 }).notNull().default("center"),
  factualReporting: varchar("factual_reporting", { length: 50 }),
  country: varchar("country", { length: 100 }),
  mediaType: varchar("media_type", { length: 50 }),
  credibility: varchar("credibility", { length: 50 }),
});

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    url: text("url").notNull().unique(),
    title: text("title").notNull(),
    language: text("language").notNull(),
    byline: text("byline").notNull(),
    excerpt: text("excerpt").notNull(),
    textContent: text("text_content").notNull(),
    keywords: text("keywords"),
    publishedTime: timestamp("published_time", { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedTimeIsKnown: boolean("published_time_is_known")
      .notNull()
      .default(false),
    thumbnailUrl: text("thumbnail_url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("articles_title_content_search_idx").using(
      "gin",
      sql`(
        setweight(to_tsvector('english', ${table.title}), 'A') ||
        setweight(to_tsvector('english', ${table.textContent}), 'B')
      )`,
    ),
  ],
);

export const entityTypeEnum = pgEnum("entity_type", [
  "person",
  "place",
  "organization",
  "event",
  "topic",
  "other",
]);
export const entityExtractionStatusEnum = pgEnum("entity_extraction_status", [
  "queued",
  "running",
  "completed",
  "failed",
]);

export const entities = pgTable(
  "entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    slug: text("slug").notNull().unique(),
    type: entityTypeEnum("type").notNull(),
    mergedIntoEntityId: uuid("merged_into_entity_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("entities_normalized_type_unique").on(
      table.normalizedName,
      table.type,
    ),
    index("entities_normalized_name_idx").on(table.normalizedName),
    index("entities_type_name_idx").on(table.type, table.name),
  ],
);

export const entityAliases = pgTable(
  "entity_aliases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    normalizedAlias: text("normalized_alias").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("entity_aliases_entity_normalized_unique").on(
      table.entityId,
      table.normalizedAlias,
    ),
    index("entity_aliases_normalized_idx").on(table.normalizedAlias),
  ],
);

export const entityExtractionRuns = pgTable(
  "entity_extraction_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    // Kept for shape compatibility with Unearth; ingestion runs leave it null.
    analysisJobId: uuid("analysis_job_id"),
    status: entityExtractionStatusEnum("status").notNull().default("queued"),
    model: text("model"),
    promptVersion: text("prompt_version").notNull().default("v1"),
    attempts: integer("attempts").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    error: text("error"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("entity_extraction_runs_article_unique").on(table.articleId),
    index("entity_extraction_runs_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    index("entity_extraction_runs_article_created_idx").on(
      table.articleId,
      table.createdAt,
    ),
  ],
);

export const articleEntities = pgTable(
  "article_entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => entityExtractionRuns.id, { onDelete: "cascade" }),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "restrict" }),
    mention: text("mention").notNull(),
    confidence: doublePrecision("confidence").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("article_entities_run_entity_unique").on(
      table.runId,
      table.entityId,
    ),
    index("article_entities_article_idx").on(table.articleId),
    index("article_entities_entity_idx").on(table.entityId),
    index("article_entities_run_idx").on(table.runId),
  ],
);

export const ingestionRunStatusEnum = pgEnum("ingestion_run_status", [
  "queued",
  "running",
  "completed",
  "failed",
]);
export const ingestionItemStatusEnum = pgEnum("ingestion_item_status", [
  "queued",
  "fetching",
  "stored",
  "duplicate",
  "skipped",
  "failed",
]);

export const ingestionSources = pgTable(
  "ingestion_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    feedUrl: text("feed_url").notNull().unique(),
    websiteUrl: text("website_url").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    config: jsonb("config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    etag: text("etag"),
    lastModified: text("last_modified"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ingestion_sources_enabled_idx").on(table.enabled)],
);

export const ingestionRuns = pgTable(
  "ingestion_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    status: ingestionRunStatusEnum("status").notNull().default("queued"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    feedsAttempted: integer("feeds_attempted").notNull().default(0),
    feedsSucceeded: integer("feeds_succeeded").notNull().default(0),
    itemsDiscovered: integer("items_discovered").notNull().default(0),
    articlesStored: integer("articles_stored").notNull().default(0),
    duplicates: integer("duplicates").notNull().default(0),
    itemsSkipped: integer("items_skipped").notNull().default(0),
    itemsFailed: integer("items_failed").notNull().default(0),
    entitiesCompleted: integer("entities_completed").notNull().default(0),
    entitiesFailed: integer("entities_failed").notNull().default(0),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ingestion_runs_created_idx").on(table.createdAt)],
);

export const ingestionItems = pgTable(
  "ingestion_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => ingestionRuns.id, { onDelete: "cascade" }),
    ingestionSourceId: uuid("ingestion_source_id")
      .notNull()
      .references(() => ingestionSources.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    articleUrl: text("article_url").notNull(),
    title: text("title").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    articleId: uuid("article_id").references(() => articles.id, {
      onDelete: "set null",
    }),
    status: ingestionItemStatusEnum("status").notNull().default("queued"),
    textSource: varchar("text_source", { length: 30 }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("ingestion_items_run_source_external_unique").on(
      table.runId,
      table.ingestionSourceId,
      table.externalId,
    ),
    index("ingestion_items_run_created_idx").on(table.runId, table.createdAt),
    index("ingestion_items_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
);

export const ingestionSourcesRelations = relations(
  ingestionSources,
  ({ many }) => ({
    items: many(ingestionItems),
  }),
);

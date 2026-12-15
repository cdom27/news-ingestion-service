import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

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

export const articles = pgTable("articles", {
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
});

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

export const entities = pgTable("entities", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
  slug: text("slug").notNull(),
  type: entityTypeEnum("type").notNull(),
  mergedIntoEntityId: uuid("merged_into_entity_id"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const entityExtractionRuns = pgTable("entity_extraction_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  articleId: uuid("article_id")
    .notNull()
    .references(() => articles.id, { onDelete: "cascade" }),
  analysisJobId: uuid("analysis_job_id"),
  status: entityExtractionStatusEnum("status").notNull().default("queued"),
  model: text("model"),
  promptVersion: text("prompt_version").notNull().default("v1"),
  attempts: integer("attempts").notNull().default(0),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  error: text("error"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const articleEntities = pgTable("article_entities", {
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
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

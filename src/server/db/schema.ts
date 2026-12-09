import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const presentationsTable = sqliteTable("presentations", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  themeId: text("theme_id").notNull(),
  slideCount: integer("slide_count").notNull().default(1),
  sourceType: text("source_type").notNull().default("manual"),
  documentJson: text("document_json").notNull(),
  firstSlideJson: text("first_slide_json"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const customStylesTable = sqliteTable("custom_styles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  prompt: text("prompt").notNull(),
  tokensJson: text("tokens_json").notNull(),
  createdAt: integer("created_at").notNull(),
});

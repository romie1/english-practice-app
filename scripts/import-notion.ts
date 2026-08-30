// One-way sync: Notion database -> Supabase (see PROJECT_PLAN.md "Content Import").
// Run with `npm run import-notion` after your partner adds a batch of items in Notion.
//
// Expected Notion database schema (property names — rename the constants below if yours differ):
//   Type        (select)      "Sentence" | "Vocabulary"
//   Mandarin    (rich text)   Mandarin sentence text (Sentence rows only)
//   Word        (title)       English word (Vocabulary rows only)
//   Translation (rich text)   Accepted English translation(s); separate multiple with " / "
//   Example     (rich text)   Optional example sentence (Vocabulary rows only)
//   Difficulty  (rich text)   Optional CEFR level, e.g. "A2" (Sentence rows only)
//
// Review state (box/streak/lastReviewedAt/nextDueAt) is owned entirely by the app and is
// only set to "new item" defaults on first import — re-running this script never touches it.

import "dotenv/config";
import { Client } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client/build/src/api-endpoints";
import { prisma } from "../lib/prisma";

const PROPERTY_NAMES = {
  type: "Type",
  mandarin: "Mandarin",
  word: "Word",
  translation: "Translation",
  example: "Example",
  difficulty: "Difficulty",
};

function isFullPage(page: unknown): page is PageObjectResponse {
  return typeof page === "object" && page !== null && "properties" in page;
}

function plainText(property: PageObjectResponse["properties"][string] | undefined): string {
  if (!property) return "";
  if (property.type === "rich_text") return property.rich_text.map((t) => t.plain_text).join("");
  if (property.type === "title") return property.title.map((t) => t.plain_text).join("");
  return "";
}

function selectValue(property: PageObjectResponse["properties"][string] | undefined): string {
  if (!property || property.type !== "select") return "";
  return property.select?.name ?? "";
}

async function importDatabase(notion: Client, databaseId: string) {
  // Notion API 2025-09+: a database's rows live under its data source(s), not the database
  // itself. Single-data-source databases (the common case) just use the first one.
  const database = await notion.databases.retrieve({ database_id: databaseId });
  const dataSourceId = "data_sources" in database ? database.data_sources[0]?.id : undefined;
  if (!dataSourceId) {
    throw new Error(`Database ${databaseId} has no data sources.`);
  }

  let sentenceCount = 0;
  let vocabCount = 0;
  let cursor: string | undefined;

  do {
    const response = await notion.dataSources.query({ data_source_id: dataSourceId, start_cursor: cursor });
    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;

    for (const page of response.results) {
      if (!isFullPage(page)) continue;

      const type = selectValue(page.properties[PROPERTY_NAMES.type]);
      const translationRaw = plainText(page.properties[PROPERTY_NAMES.translation]);
      const acceptedTranslations = translationRaw
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);

      if (type === "Sentence") {
        const mandarinText = plainText(page.properties[PROPERTY_NAMES.mandarin]);
        const difficulty = plainText(page.properties[PROPERTY_NAMES.difficulty]) || null;
        if (!mandarinText || acceptedTranslations.length === 0) continue;

        await prisma.sentence.upsert({
          where: { notionPageId: page.id },
          update: { mandarinText, acceptedTranslations, difficulty },
          create: { notionPageId: page.id, mandarinText, acceptedTranslations, difficulty },
        });
        sentenceCount++;
      } else if (type === "Vocabulary") {
        const word = plainText(page.properties[PROPERTY_NAMES.word]);
        const example = plainText(page.properties[PROPERTY_NAMES.example]) || null;
        const translation = acceptedTranslations[0];
        if (!word || !translation) continue;

        await prisma.vocabWord.upsert({
          where: { notionPageId: page.id },
          update: { word, translation, example },
          create: { notionPageId: page.id, word, translation, example },
        });
        vocabCount++;
      }
    }
  } while (cursor);

  return { sentenceCount, vocabCount };
}

async function main() {
  const token = process.env.NOTION_TOKEN;
  const databaseId = process.env.NOTION_DATABASE_ID;

  if (!token || !databaseId) {
    console.error("Set NOTION_TOKEN and NOTION_DATABASE_ID in .env before running this script.");
    process.exit(1);
  }

  const notion = new Client({ auth: token });
  const { sentenceCount, vocabCount } = await importDatabase(notion, databaseId);

  console.log(`Imported/updated ${sentenceCount} sentence(s) and ${vocabCount} vocabulary word(s).`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { Client } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client/build/src/api-endpoints";

export function createNotionClient(token: string) {
  return new Client({ auth: token });
}

export function isFullPage(page: unknown): page is PageObjectResponse {
  return typeof page === "object" && page !== null && "properties" in page;
}

type NotionProperty = PageObjectResponse["properties"][string];

/** Flattens Notion's rich_text/title arrays into a plain string. */
export function plainText(property: NotionProperty | undefined): string {
  if (!property) return "";
  if (property.type === "rich_text") return property.rich_text.map((t) => t.plain_text).join("");
  if (property.type === "title") return property.title.map((t) => t.plain_text).join("");
  return "";
}

export function selectValue(property: NotionProperty | undefined): string {
  if (!property || property.type !== "select") return "";
  return property.select?.name ?? "";
}

export function urlValue(property: NotionProperty | undefined): string {
  if (!property) return "";
  if (property.type === "url") return property.url ?? "";
  return plainText(property);
}

/** `Date Added` is a Notion `Created time` property (spec §10), with a date fallback. */
export function dateValue(property: NotionProperty | undefined): Date | null {
  if (!property) return null;
  if (property.type === "created_time") return new Date(property.created_time);
  if (property.type === "date" && property.date?.start) return new Date(property.date.start);
  const text = plainText(property);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Notion API 2025-09+: a database's rows live under its data source(s), not the database
 * itself. Single-data-source databases (the common case) use the first one.
 */
export async function resolveDataSourceId(notion: Client, databaseId: string) {
  const database = await notion.databases.retrieve({ database_id: databaseId });
  const dataSourceId = "data_sources" in database ? database.data_sources[0]?.id : undefined;
  if (!dataSourceId) {
    throw new Error(`Notion database ${databaseId} has no data sources.`);
  }
  return dataSourceId;
}

/**
 * Reads every page in the database, following pagination to the end.
 *
 * Spec §10 requires the full set to be staged and validated before anything is written, so
 * this deliberately returns all pages rather than streaming them into the database.
 */
export async function fetchAllPages(notion: Client, databaseId: string) {
  const dataSourceId = await resolveDataSourceId(notion, databaseId);
  const pages: PageObjectResponse[] = [];
  let cursor: string | undefined;

  do {
    const response = await notion.dataSources.query({
      data_source_id: dataSourceId,
      start_cursor: cursor,
    });
    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
    for (const page of response.results) {
      if (isFullPage(page)) pages.push(page);
    }
  } while (cursor);

  return pages;
}

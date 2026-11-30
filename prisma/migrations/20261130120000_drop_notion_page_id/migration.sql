-- The Notion API sync was removed: the exam bank is imported from a CSV (or .xlsx) export,
-- which carries no Notion page UUID. The `ID` column has always been the upsert key, so
-- this column was provenance only and nothing read it.

-- DropIndex
DROP INDEX "Question_notionPageId_key";

-- AlterTable
ALTER TABLE "Question" DROP COLUMN "notionPageId";

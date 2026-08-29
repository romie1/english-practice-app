import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { sentenceDeck, vocabDeck } from "../lib/mock-data";

// No User row is seeded here: this app is single-profile (see PROJECT_PLAN.md "Profile
// Model"), and lib/current-user.ts lazily creates that one User row, keyed by the real
// Supabase Auth id, on first authenticated request.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Reusing the mock item's id as notionPageId just to make this seed idempotent (upsert
  // needs a unique key). Real rows will get a real Notion page id once step 9 lands.
  for (const sentence of sentenceDeck) {
    await prisma.sentence.upsert({
      where: { notionPageId: sentence.id },
      update: {},
      create: {
        notionPageId: sentence.id,
        mandarinText: sentence.mandarin,
        acceptedTranslations: sentence.acceptedTranslations,
        difficulty: sentence.difficulty,
        box: sentence.box.toUpperCase() as "WEEKLY" | "REVIEW" | "MONTHLY" | "MASTERED",
        streak: sentence.streak,
      },
    });
  }

  for (const word of vocabDeck) {
    await prisma.vocabWord.upsert({
      where: { notionPageId: word.id },
      update: {},
      create: {
        notionPageId: word.id,
        word: word.english,
        translation: word.translation,
        example: word.example,
        box: word.box.toUpperCase() as "WEEKLY" | "REVIEW" | "MONTHLY" | "MASTERED",
        streak: word.streak,
      },
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

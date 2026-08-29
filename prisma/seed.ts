import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { sentenceDeck, vocabDeck } from "../lib/mock-data";

// This app is single-profile by design (see PROJECT_PLAN.md "Profile Model"), so there is
// exactly one User row. Its id is a placeholder until Supabase Auth is wired up (build order
// step 10), at which point it should be updated to match the real auth.users row.
const SEED_USER_ID = "00000000-0000-0000-0000-000000000001";
const SEED_USER_EMAIL = "r.casio22@gmail.com";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.user.upsert({
    where: { id: SEED_USER_ID },
    update: {},
    create: { id: SEED_USER_ID, email: SEED_USER_EMAIL },
  });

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

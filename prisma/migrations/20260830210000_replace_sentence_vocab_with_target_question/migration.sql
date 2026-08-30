-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('PRODUCTION', 'RECOGNITION', 'CHOICE');

-- CreateEnum
CREATE TYPE "Skill" AS ENUM ('VOCABULARY', 'PHRASE', 'PATTERN', 'GRAMMAR', 'SYNONYM', 'CONFUSABLE');

-- CreateEnum
CREATE TYPE "AttemptResult" AS ENUM ('CORRECT', 'ALMOST', 'INCORRECT');

-- CreateEnum
CREATE TYPE "TargetStatus" AS ENUM ('NEW', 'LEARNING', 'REVIEW', 'MASTERED');

-- DropForeignKey
ALTER TABLE "Attempt" DROP CONSTRAINT "Attempt_userId_fkey";

-- AlterTable
ALTER TABLE "Attempt" DROP COLUMN "correct",
DROP COLUMN "exerciseId",
DROP COLUMN "exerciseType",
DROP COLUMN "userId",
ADD COLUMN     "hintUsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "overridden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "questionId" TEXT NOT NULL,
ADD COLUMN     "result" "AttemptResult" NOT NULL,
ADD COLUMN     "targetId" TEXT NOT NULL;

-- DropTable
DROP TABLE "Sentence";

-- DropTable
DROP TABLE "User";

-- DropTable
DROP TABLE "VocabWord";

-- DropEnum
DROP TYPE "Box";

-- DropEnum
DROP TYPE "ExerciseType";

-- CreateTable
CREATE TABLE "Target" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "skill" "Skill" NOT NULL,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "status" "TargetStatus" NOT NULL DEFAULT 'NEW',
    "nextDueAt" TIMESTAMP(3),
    "lastReviewedAt" TIMESTAMP(3),
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "almostCount" INTEGER NOT NULL DEFAULT 0,
    "incorrectCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Target_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "type" "QuestionType" NOT NULL,
    "prompt" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "acceptedAnswers" TEXT[],
    "choiceA" TEXT,
    "choiceB" TEXT,
    "choiceC" TEXT,
    "choiceD" TEXT,
    "correctOption" TEXT,
    "hint" TEXT,
    "explanation" TEXT,
    "noteTitle" TEXT,
    "noteUrl" TEXT,
    "relatedNoteTitle" TEXT,
    "relatedNoteUrl" TEXT,
    "dateAdded" TIMESTAMP(3) NOT NULL,
    "notionPageId" TEXT,
    "contentHash" TEXT NOT NULL,
    "timesShown" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "almostCount" INTEGER NOT NULL DEFAULT 0,
    "incorrectCount" INTEGER NOT NULL DEFAULT 0,
    "hintUsedCount" INTEGER NOT NULL DEFAULT 0,
    "lastResult" "AttemptResult",
    "lastReviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Target_nextDueAt_idx" ON "Target"("nextDueAt");

-- CreateIndex
CREATE INDEX "Target_status_idx" ON "Target"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Question_notionPageId_key" ON "Question"("notionPageId");

-- CreateIndex
CREATE INDEX "Question_targetId_idx" ON "Question"("targetId");

-- CreateIndex
CREATE INDEX "Question_dateAdded_idx" ON "Question"("dateAdded");

-- CreateIndex
CREATE INDEX "Question_lastResult_idx" ON "Question"("lastResult");

-- CreateIndex
CREATE INDEX "Attempt_questionId_createdAt_idx" ON "Attempt"("questionId", "createdAt");

-- CreateIndex
CREATE INDEX "Attempt_targetId_createdAt_idx" ON "Attempt"("targetId", "createdAt");

-- CreateIndex
CREATE INDEX "Attempt_createdAt_idx" ON "Attempt"("createdAt");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Target"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

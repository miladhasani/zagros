-- CreateEnum
CREATE TYPE "ResidentFeedbackStatus" AS ENUM ('OPEN', 'ANSWERED');

-- CreateTable
CREATE TABLE "ResidentFeedback" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "ResidentFeedbackStatus" NOT NULL DEFAULT 'OPEN',
    "reply" TEXT NOT NULL DEFAULT '',
    "repliedAt" TIMESTAMP(3),
    "reviewerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResidentFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResidentFeedback_status_createdAt_idx" ON "ResidentFeedback"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ResidentFeedback_authorId_createdAt_idx" ON "ResidentFeedback"("authorId", "createdAt");

-- AddForeignKey
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResidentFeedback" ADD CONSTRAINT "ResidentFeedback_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

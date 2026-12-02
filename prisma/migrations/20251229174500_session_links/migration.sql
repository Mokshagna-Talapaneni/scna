-- AlterTable
ALTER TABLE "ChatLog" ADD COLUMN "codeAssignmentId" TEXT;

-- AlterTable
ALTER TABLE "VideoRecording" ADD COLUMN "codeAssignmentId" TEXT;

-- AlterTable
ALTER TABLE "SurveyResponse" ADD COLUMN "codeAssignmentId" TEXT;

-- CreateIndex
CREATE INDEX "ChatLog_codeAssignmentId_idx" ON "ChatLog"("codeAssignmentId");

-- CreateIndex
CREATE INDEX "VideoRecording_codeAssignmentId_idx" ON "VideoRecording"("codeAssignmentId");

-- CreateIndex
CREATE INDEX "SurveyResponse_codeAssignmentId_idx" ON "SurveyResponse"("codeAssignmentId");

-- AddForeignKey
ALTER TABLE "ChatLog" ADD CONSTRAINT "ChatLog_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoRecording" ADD CONSTRAINT "VideoRecording_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_codeAssignmentId_fkey" FOREIGN KEY ("codeAssignmentId") REFERENCES "CodeAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "GradeScale" AS ENUM ('CGPA_10', 'PERCENT_100');

-- CreateEnum
CREATE TYPE "ResumeStatus" AS ENUM ('PENDING', 'READY');

-- AlterTable
ALTER TABLE "student_academics" ADD COLUMN     "gradeScale" "GradeScale";

-- AlterTable
ALTER TABLE "student_resumes" ADD COLUMN     "status" "ResumeStatus" NOT NULL DEFAULT 'READY';

-- CreateIndex
CREATE INDEX "student_resumes_studentId_status_idx" ON "student_resumes"("studentId", "status");

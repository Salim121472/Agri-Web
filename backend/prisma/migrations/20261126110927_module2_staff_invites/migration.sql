-- AlterEnum
ALTER TYPE "AuthTokenType" ADD VALUE 'INVITATION';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SecurityEventType" ADD VALUE 'STAFF_INVITED';
ALTER TYPE "SecurityEventType" ADD VALUE 'INVITATION_ACCEPTED';
ALTER TYPE "SecurityEventType" ADD VALUE 'STAFF_UPDATED';
ALTER TYPE "SecurityEventType" ADD VALUE 'ROLE_CHANGED';
ALTER TYPE "SecurityEventType" ADD VALUE 'STAFF_DISABLED';
ALTER TYPE "SecurityEventType" ADD VALUE 'STAFF_ENABLED';

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;

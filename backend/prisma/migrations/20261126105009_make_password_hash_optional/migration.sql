/*
  Warnings:

  - The values [INVITATION] on the enum `AuthTokenType` will be removed. If these variants are still used in the database, this will fail.
  - The values [STAFF_INVITED,INVITATION_ACCEPTED,STAFF_UPDATED,ROLE_CHANGED,STAFF_DISABLED,STAFF_ENABLED] on the enum `SecurityEventType` will be removed. If these variants are still used in the database, this will fail.
  - Made the column `passwordHash` on table `User` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "AuthTokenType_new" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');
ALTER TABLE "AuthToken" ALTER COLUMN "type" TYPE "AuthTokenType_new" USING ("type"::text::"AuthTokenType_new");
ALTER TYPE "AuthTokenType" RENAME TO "AuthTokenType_old";
ALTER TYPE "AuthTokenType_new" RENAME TO "AuthTokenType";
DROP TYPE "public"."AuthTokenType_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "SecurityEventType_new" AS ENUM ('OWNER_REGISTERED', 'EMAIL_VERIFIED', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGIN_BLOCKED', 'ACCOUNT_LOCKED', 'MFA_CHALLENGE_FAILED', 'LOGOUT', 'REFRESH_TOKEN_REUSED', 'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET', 'PASSWORD_CHANGED', 'MFA_ENABLED', 'MFA_DISABLED', 'MFA_RECOVERY_CODE_USED', 'MFA_RECOVERY_CODES_REGENERATED', 'SESSION_REVOKED', 'ALL_SESSIONS_REVOKED');
ALTER TABLE "SecurityEvent" ALTER COLUMN "type" TYPE "SecurityEventType_new" USING ("type"::text::"SecurityEventType_new");
ALTER TYPE "SecurityEventType" RENAME TO "SecurityEventType_old";
ALTER TYPE "SecurityEventType_new" RENAME TO "SecurityEventType";
DROP TYPE "public"."SecurityEventType_old";
COMMIT;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "passwordHash" SET NOT NULL;

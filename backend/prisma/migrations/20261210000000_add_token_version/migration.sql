-- Raised on password changes so that older login tokens stop working.
ALTER TABLE "User" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

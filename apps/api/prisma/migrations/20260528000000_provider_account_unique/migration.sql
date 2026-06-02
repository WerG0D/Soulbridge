CREATE UNIQUE INDEX "ConnectedAccount_platform_providerUserId_key"
ON "ConnectedAccount"("platform", "providerUserId")
WHERE "providerUserId" IS NOT NULL;

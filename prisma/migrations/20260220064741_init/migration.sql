-- CreateTable
CREATE TABLE "Spin" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "emailNorm" TEXT NOT NULL,
    "qrImageUrl" TEXT NOT NULL,
    "prizeLabel" TEXT NOT NULL,
    "prizeAmount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Spin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Spin_emailNorm_key" ON "Spin"("emailNorm");

-- CreateIndex
CREATE INDEX "Spin_createdAt_idx" ON "Spin"("createdAt");

-- CreateIndex
CREATE INDEX "Spin_prizeAmount_idx" ON "Spin"("prizeAmount");

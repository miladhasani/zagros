CREATE TABLE "FundTransfer" (
    "id" TEXT NOT NULL,
    "fromFund" "FundType" NOT NULL,
    "toFund" "FundType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "jalaliYear" INTEGER NOT NULL,
    "jalaliMonth" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "transactionNumber" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FundTransfer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FundTransfer_jalaliYear_jalaliMonth_idx" ON "FundTransfer"("jalaliYear", "jalaliMonth");

ALTER TABLE "FundTransfer" ADD CONSTRAINT "FundTransfer_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

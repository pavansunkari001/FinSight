# FinSight AI — Database Design (MongoDB Atlas)

Every organization-owned collection stores `organizationId` (ObjectId, indexed) and all backend queries derive `organizationId` strictly from the authenticated user's database record.

## Collections (12)
1. **`organizations`** — `name`, unique `slug`, `industry`, `currency`, `fiscalYearStartMonth`, `taxId`, `address`, `ownerId`, `isActive`.
2. **`users`** — `organizationId`, `name`, unique lowercase `email`, `passwordHash` (`select: false`), `role`, `tokenVersion`, reset token hash/expiry (`select: false`).
   - Indexes: `{ email: 1 }` unique, `{ organizationId: 1, role: 1 }`, `{ organizationId: 1, isActive: 1 }`.
3. **`transactions`** — `organizationId`, `transactionId`, `type`, `amount` (**Decimal128**), `currency`, `category`, `counterparty`, `description`, `transactionDate`, `paymentMethod`, `referenceNumber`, `source`.
   - Indexes: `{ organizationId: 1, transactionId: 1 }` unique, `{ organizationId: 1, transactionDate: -1 }`, `{ organizationId: 1, type: 1, transactionDate: -1 }`, `{ organizationId: 1, category: 1, transactionDate: -1 }`.
4. **`invoices`** — `organizationId`, `invoiceNumber`, `direction`, `partyName`, `issueDate`, `dueDate`, `lineItems`, `subtotal`/`taxAmount`/`totalAmount`/`amountPaid` (**Decimal128**), `status`, `documentId`.
   - Indexes: `{ organizationId: 1, invoiceNumber: 1 }` unique, `{ organizationId: 1, status: 1, dueDate: 1 }`, `{ organizationId: 1, direction: 1, dueDate: 1 }`.
5. **`documents`** — `organizationId`, `originalName`, `storageKey` (`select: false`), `mimeType`, `sizeBytes`, `checksumSha256`, `documentType`, `processingStatus`, `extractionMethod`, `pages[]`, `extractedText`, `chunkCount`.
6. **`chunks`** — `organizationId`, `documentId`, `documentName`, `documentType`, `pageNumber`, `chunkIndex`, `text`, `embedding` (1536-dim float array for `text-embedding-3-small`, `select: false`).
   - Vector Search Index: see [vector-search-index.json](./vector-search-index.json).
7. **`conversations`** — `organizationId`, `userId`, `title`, `messageCount`, `lastMessageAt`.
8. **`messages`** — `organizationId`, `conversationId`, `role`, `content`, `citations[]`, `toolActivity[]`, `meta`.
9. **`reports`** — `organizationId`, `title`, `reportType`, `periodKey`, `periodLabel`, `sections`, `aiNarrative`, `generatedBy`.
10. **`anomalies`** — `organizationId`, unique `ruleKey`, `transactionId`, `anomalyType`, `severity`, `detectionScore`, `explanation`, `reviewStatus`, `reviewedBy`, `reviewNotes`.
11. **`notifications`** — `organizationId`, `type`, `severity`, `title`, `message`, `isRead`, sparse unique `dedupKey`.
12. **`auditLogs`** — `organizationId`, `userId`, `action`, `resourceType`, `resourceId`, sanitized `metadata`, `ipAddress`, `userAgent`.

## Monetary Precision Policy
Authoritative money values are stored as MongoDB `Decimal128` and summed/compared in Node.js using `BigInt` minor units (`server/src/utils/money.js`), avoiding IEEE-754 floating-point drift.

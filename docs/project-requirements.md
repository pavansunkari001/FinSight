# FinSight AI — Project Requirements Summary

**FinSight AI** is a multi-tenant, AI-powered financial intelligence and decision support platform for small and medium-sized businesses.

## Target Roles & Access Control
| Role | Access Scope |
| --- | --- |
| **Owner** | Full organization access including Admin management, billing settings, and audit logs |
| **Admin** | Manage team members (Accountant/Analyst), org settings, financial records, and audit logs |
| **Accountant** | Manage transactions, invoices, documents, anomaly reviews, and reports |
| **Financial Analyst** | Read-only financial records, AI Analyst/RAG queries, anomaly viewing, and report generation |

## Implemented Modules (1–17)
1. **Authentication & Authorization** — org registration, JWT + HttpOnly cookie auth, bcrypt (cost 12), server-side `tokenVersion` revocation, password reset flow, strict RBAC.
2. **Business Dashboard** — KPI cards, period deltas, 6-month trend, expense donut chart, recent ledger items, overdue invoice alerts, deterministic insights.
3. **Transaction Management** — Decimal128 ledger, CRUD, search/filter/sort/paginate, RFC-4180 CSV import & formula-safe export.
4. **Revenue Analytics** — gross/refund/net revenue, zero-safe growth %, monthly/quarterly/annual trends, customer & category breakdown.
5. **Expense Intelligence** — period comparison, category driver explanations, vendor spending breakdown.
6. **Invoice Management** — customer receivables & supplier payables, auto-numbering, duplicate protection, overdue tracking.
7. **Financial Document Management** — magic-byte validated private file storage, authenticated streaming, search & preview.
8. **AI Document Intelligence** — page-preserving PDF extraction (`pdfjs-dist`), Tesseract OCR, text cleaning, async processing queue.
9. **Retrieval-Augmented Generation (RAG)** — chunking, `text-embedding-3-small`, MongoDB Atlas `$vectorSearch` with strict `organizationId` filtering & fallbacks, XML prompt-injection defense, page citations.
10. **AI Financial Analyst** — grounded Q&A combining structured financial services and RAG evidence.
11. **AI Agent System** — OpenAI Responses API function-calling loop (`MAX_TOOL_STEPS = 5`), strict tool registry/executor, 8 read-only tools.
12. **Cash-Flow Intelligence** — inflow/outflow/net cash flow, receivables/payables, trailing-average 3-month estimate with explicit disclaimers.
13. **Anomaly Detection** — explainable rule-based alerts (duplicates, large spikes, new vendors, repeated amounts) + human review workflow.
14. **Financial Report Generator** — 9 report types, 10 structured sections, AI/deterministic narrative, PDF (`pdfkit`) & CSV exports.
15. **AI Chat Interface** — conversation persistence, tool activity badges, source citations, copy response, suggested prompts.
16. **Notifications & Alerts** — deduplicated alerts for overdue invoices, anomalies, and generated reports.
17. **Audit Logs** — tracks auth, transactions, invoices, documents, anomaly reviews, permissions, and reports with automatic secret redaction.

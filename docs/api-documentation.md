# FinSight AI — REST API Documentation

Base URL (local): `http://localhost:5000/api`
All protected endpoints require either `Authorization: Bearer <JWT>` or the HttpOnly `finsight_token` cookie.

## Health
- `GET /api/health` — Public. Service status, uptime, and MongoDB connection state.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Public. Creates Organization + Owner user.
- `POST /api/auth/login` — Public. Authenticates user and sets JWT cookie + returns token.
- `POST /api/auth/forgot-password` — Public. Issues 30-min reset token (`devResetToken` in non-prod only).
- `POST /api/auth/reset-password` — Public. Resets password and revokes existing sessions.
- `GET /api/auth/me` — Auth. Returns user + organization profile.
- `POST /api/auth/logout` — Auth. Increments `tokenVersion` and clears cookie.
- `PATCH /api/auth/profile` — Auth. Updates name, jobTitle, phone.
- `POST /api/auth/change-password` — Auth. Updates password & revokes other sessions.

## Organization & Audit (`/api/organization`, `/api/audit-logs`)
- `GET /api/organization` — Auth. Returns org metadata.
- `PATCH /api/organization` — Owner/Admin.
- `GET /api/organization/members` — Owner/Admin.
- `POST /api/organization/members` — Owner/Admin.
- `PATCH /api/organization/members/:memberId` — Owner/Admin.
- `GET /api/audit-logs` — Owner/Admin. Paginated, redacted security logs.

## Transactions (`/api/transactions`)
- `POST /api/transactions` — Owner/Admin/Accountant.
- `GET /api/transactions` — All org roles (`q`, `type`, `category`, `paymentMethod`, `startDate`, `endDate`, `sortBy`, `sortOrder`, `page`, `limit`).
- `GET /api/transactions/export` — All org roles. Downloads formula-safe CSV.
- `POST /api/transactions/import` — Owner/Admin/Accountant. Batch CSV import (max 500 rows).
- `GET /api/transactions/:id` — All org roles.
- `PUT /api/transactions/:id` — Owner/Admin/Accountant.
- `DELETE /api/transactions/:id` — Owner/Admin/Accountant.

## Financial Analytics (`/api/finance`)
- `GET /api/finance/summary` — All org roles. Dashboard KPIs, trends, expense breakdown, invoice stats & insights.
- `GET /api/finance/revenue` — All org roles (`period`, `groupBy`).
- `GET /api/finance/expenses` — All org roles (`period`, `groupBy`, includes driver explanations).
- `GET /api/finance/cash-flow` — All org roles (`period`, includes 3-month statistical baseline estimate).

## Invoices (`/api/invoices`)
- `GET /api/invoices/overdue` — All org roles.
- `GET /api/invoices/summary` — All org roles.
- `GET /api/invoices/parties?direction=sales|purchase` — All org roles.
- `POST /api/invoices` — Owner/Admin/Accountant.
- `GET /api/invoices` — All org roles.
- `GET /api/invoices/:id` — All org roles.
- `PUT /api/invoices/:id` — Owner/Admin/Accountant.
- `DELETE /api/invoices/:id` — Owner/Admin/Accountant.

## Documents (`/api/documents`)
- `POST /api/documents/upload` — Owner/Admin/Accountant (`multipart/form-data`, field `file`).
- `GET /api/documents` — All org roles.
- `GET /api/documents/:id` — All org roles (includes extracted page-by-page text).
- `GET /api/documents/:id/download` — All org roles (authenticated stream with `nosniff`).
- `POST /api/documents/:id/reprocess` — Owner/Admin/Accountant.
- `DELETE /api/documents/:id` — Owner/Admin/Accountant (removes file, doc & chunks).

## RAG (`/api/rag`)
- `POST /api/rag/search` — All org roles (`ai:use`).
- `POST /api/rag/ask` — All org roles (`ai:use`).
- `POST /api/rag/reindex/:documentId` — Owner/Admin/Accountant.

## AI Agent & Conversations (`/api/agent`)
- `POST /api/agent/chat` — All org roles (`ai:use`). Runs OpenAI Responses API tool loop (or deterministic fallback).
- `GET /api/agent/conversations` — All org roles.
- `GET /api/agent/conversations/:id` — Conversation owner within org.
- `DELETE /api/agent/conversations/:id` — Conversation owner within org.

## Anomalies, Notifications & Reports
- `POST /api/anomalies/scan` — All org roles.
- `GET /api/anomalies` — All org roles.
- `GET /api/anomalies/:id` — All org roles.
- `PATCH /api/anomalies/:id/review` — Owner/Admin/Accountant.
- `GET /api/notifications` — All org roles (`?sync=true&unreadOnly=true`).
- `PATCH /api/notifications/:id/read` — All org roles.
- `PATCH /api/notifications/read-all` — All org roles.
- `POST /api/reports` — All org roles (`reports:generate`).
- `GET /api/reports` — All org roles.
- `GET /api/reports/:id` — All org roles.
- `GET /api/reports/:id/export?format=pdf|csv` — All org roles.

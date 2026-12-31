# FinSight AI — Testing Guide

## Run All Automated Tests
```bash
cd ~/Desktop/finsight
npm --prefix server test
```

## Included Test Suites (10 files, 44 tests)
1. `tests/health.test.js` — API health check & structured 404 handling.
2. `tests/auth.test.js` — live Atlas integration test creating 2 separate organizations verifying registration, duplicate email `409`, invalid login `401`, `/me`, cross-org `403`, Analyst RBAC enforcement, audit log secret redaction, password reset + token revocation, and logout revocation.
3. `tests/finance.test.js` — BigInt money precision, zero-baseline growth, RFC-4180 CSV parser, CWE-1236 formula neutralization, date range presets, and route guards.
4. `tests/invoice.test.js` — line-item/tax/total math, overdue calculation & `daysOverdue`, draft/paid/cancelled exclusions, and route guards.
5. `tests/document.test.js` — PDF/PNG/JPEG/TXT magic-byte signature validation, text cleaning, path traversal guard, and route guards.
6. `tests/rag.test.js` — page-preserving chunking, cosine similarity math, XML prompt-injection context wrapping, and route guards.
7. `tests/agent.test.js` — conversation API auth guards.
8. `tests/agentTools.test.js` — all 8 tool schemas, rejection of unknown tools, Zod argument validation.
9. `tests/anomaly.test.js` — duplicate payment, large expense, unexpected vendor detection, neutral non-accusatory wording, and route guards.
10. `tests/report.test.js` — cash-flow statistical estimate math & disclaimers, CSV export formatting, and route guards.

## Seed Fictional Demo Data (INR)
```bash
cd ~/Desktop/finsight/server
node src/scripts/seedDemoData.js
# Or into your own account:
node src/scripts/seedDemoData.js owner@yourcompany.com
```
Standalone demo login: `demo.owner@novacraft-demo.in` / `DemoUser#2026`.

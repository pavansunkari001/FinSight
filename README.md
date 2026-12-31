<<<<<<< HEAD
# FinSight AI

**AI-Powered Financial Intelligence and Decision Support Agent for Businesses**

A production-oriented MERN + Generative AI + RAG + AI Agent platform built for small and medium-sized businesses.

## Project Progress Checklist

- [x] **Phase 1**: Project initialization, folder structure, Express server, React + Vite + Tailwind setup, MongoDB Atlas connection, and Health-Check API
- [x] **Phase 2**: Authentication, Organization creation, Role-based access control (RBAC), Audit Logs baseline, and protected frontend routes
- [x] **Phase 3**: Transaction model (Decimal128), Transaction APIs (CRUD + CSV import/export), Revenue/Expense calculation services, Seed script, and interactive Recharts Dashboard
- [x] **Phase 4**: Invoice management, Customers/Suppliers, Decimal128 totals, duplicate prevention, and automatic overdue tracking
- [x] **Phase 5**: Document upload (magic-byte validated), private storage, page-preserving PDF extraction (`pdfjs-dist`), OCR (`tesseract.js`), and async processing jobs
- [x] **Phase 6**: Text chunking, embeddings (`text-embedding-3-small`), MongoDB Atlas Vector Search, RAG retrieval, prompt-injection defense & citations
- [x] **Phase 7**: AI chat interface, conversation persistence, citations, copy response & suggested questions
- [x] **Phase 8**: AI agent with OpenAI Responses API function calling, tool registry/executor & 8 read-only backend tools
- [x] **Phase 9**: Explainable anomaly detection, persisted alerts, human review workflow & Notifications Center
- [x] **Phase 10**: Cash-Flow Intelligence, statistical baseline forecasting, Financial Report Generator & PDF/CSV exports
- [x] **Phase 11**: Complete documentation (`docs/`), reverse-proxy hardening, Vite code splitting, final verification & deployment guide

## Folder Structure

```text
finsight/
├── client/                  # React + Vite + Tailwind CSS frontend
├── server/                  # Node.js + Express + Mongoose backend (ES modules)
├── docs/                    # Project documentation
├── .gitignore
├── package.json             # Convenient root scripts
└── README.md
```

## Quick Start (Phase 1)

### 1. Install Dependencies

```bash
cd ~/Desktop/finsight
npm run install:all
```

### 2. Configure Environment Variables

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Update `server/.env` with your MongoDB Atlas `MONGODB_URI` and a strong `JWT_SECRET`.

### 3. Run Backend & Frontend (Two Terminal Tabs)

**Terminal 1 (Backend):**
```bash
cd ~/Desktop/finsight/server
npm run dev
```

**Terminal 2 (Frontend):**
```bash
cd ~/Desktop/finsight/client
npm run dev
```

### 4. Verify Health Check

```bash
curl http://localhost:5000/api/health
```

Open `http://localhost:5173` in your browser.
=======
# FinSight
>>>>>>> 25e9d65a2ca2774339f2af5150925fe228b8c835

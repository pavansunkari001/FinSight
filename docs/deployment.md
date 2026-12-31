# FinSight AI — Deployment Guide

## Recommended Production Stack
- **Frontend**: Vercel (Root Directory: `client`, Build: `npm run build`, Output: `dist`)
- **Backend**: Render or Railway (Root Directory: `server`, Build: `npm install`, Start: `npm start`)
- **Database**: MongoDB Atlas (M0+ for dev, M10+ with automated backups for production)
- **AI**: OpenAI API (`OPENAI_API_KEY`, `gpt-4o-mini`, `text-embedding-3-small`)
- **Document Storage**: Replace local private disk storage (`server/src/config/storage.js`) with a private S3/R2/GCS bucket before horizontal scaling.

## Required Production Environment Variables

### Backend (`server`)
```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/finsight_ai?retryWrites=true&w=majority
JWT_SECRET=<minimum-48-char-random-hex>
JWT_EXPIRES_IN=7d
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
CLIENT_URL=https://your-app.vercel.app
VECTOR_INDEX_NAME=finsight_chunks_vector_index
STORAGE_PROVIDER=local
PRIVATE_STORAGE_PATH=./storage/private
MAX_UPLOAD_FILE_SIZE_MB=10
```

### Frontend (`client`)
```env
VITE_API_URL=https://your-api.onrender.com/api
```
> Never place `OPENAI_API_KEY`, `JWT_SECRET`, or `MONGODB_URI` in any `VITE_*` variable.

## MongoDB Atlas Vector Search Setup
Create index `finsight_chunks_vector_index` on collection `chunks` using [vector-search-index.json](./vector-search-index.json).

## Pre-Launch Security Checklist
- [ ] `NODE_ENV=production` enabled (hides stack traces & disables `devResetToken` response field; enables `secure` cookies and `trust proxy`).
- [ ] Strong unique `JWT_SECRET` (48+ random bytes).
- [ ] `CLIENT_URL` restricted strictly to your production frontend domain (no `*`).
- [ ] MongoDB Atlas Network Access restricted to backend egress IPs.
- [ ] Scheduled MongoDB Atlas backups & point-in-time recovery enabled.
- [ ] Health monitor pointed at `GET /api/health`.
- [ ] Private object storage configured for persistent uploaded documents across container restarts.

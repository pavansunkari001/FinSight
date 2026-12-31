import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('Phase 1 API Health Check', () => {
  it('GET /api/health returns service status and database state', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('FinSight AI API');
    expect(['healthy', 'degraded']).toContain(res.body.status);
    expect(res.body.database).toHaveProperty('status');
    expect(res.body.database).toHaveProperty('connected');
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('uptimeSeconds');
  });

  it('GET /api/unknown-route returns structured 404 JSON', async () => {
    const res = await request(app).get('/api/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

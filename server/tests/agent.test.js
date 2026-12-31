import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('Phase 7 Agent Chat API Auth Guards', () => {
  it('blocks unauthenticated requests to all agent conversation endpoints', async () => {
    expect((await request(app).post('/api/agent/chat').send({ message: 'Hi' })).status).toBe(401);
    expect((await request(app).get('/api/agent/conversations')).status).toBe(401);
    expect((await request(app).get('/api/agent/conversations/000000000000000000000001')).status).toBe(401);
    expect((await request(app).delete('/api/agent/conversations/000000000000000000000001')).status).toBe(401);
  });
});

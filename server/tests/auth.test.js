import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { AuditLog } from '../src/models/AuditLog.js';

const RUN_ID = Date.now();
const ORG_A_EMAIL = `owner.a.${RUN_ID}@finsight-test.local`;
const ORG_B_EMAIL = `owner.b.${RUN_ID}@finsight-test.local`;
const ANALYST_A_EMAIL = `analyst.a.${RUN_ID}@finsight-test.local`;
const STRONG_PW = 'FinSight#2026';

let dbReady = false;
let orgAToken = '';
let orgAId = '';
let orgBToken = '';
let orgBId = '';
let analystAToken = '';
let analystAId = '';
let createdOrgIds = [];

describe('Phase 2 Auth, Organization Isolation & RBAC', () => {
  beforeAll(async () => {
    dbReady = await connectDB();
  });

  afterAll(async () => {
    if (dbReady && createdOrgIds.length > 0) {
      await AuditLog.deleteMany({ organizationId: { $in: createdOrgIds } });
      await User.deleteMany({ organizationId: { $in: createdOrgIds } });
      await Organization.deleteMany({ _id: { $in: createdOrgIds } });
    }
    await disconnectDB();
  });

  it('rejects unauthenticated access to /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('TOKEN_MISSING');
  });

  it('validates registration payload with Zod', async () => {
    const res = await request(app).post('/api/auth/register').send({
      businessName: 'A',
      name: 'X',
      email: 'not-an-email',
      password: 'weak',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toHaveProperty('body');
  });

  it('registers Organization A and Owner A', async () => {
    if (!dbReady) return;
    const res = await request(app).post('/api/auth/register').send({
      businessName: `Acme Exports ${RUN_ID}`,
      industry: 'Manufacturing',
      currency: 'INR',
      name: 'Aarav Sharma',
      email: ORG_A_EMAIL,
      password: STRONG_PW,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.role).toBe('owner');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.organization.currency).toBe('INR');

    orgAToken = res.body.data.token;
    orgAId = res.body.data.organization.id;
    createdOrgIds.push(orgAId);
  });

  it('registers Organization B and Owner B', async () => {
    if (!dbReady) return;
    const res = await request(app).post('/api/auth/register').send({
      businessName: `Horizon Tech ${RUN_ID}`,
      industry: 'SaaS',
      currency: 'USD',
      name: 'Priya Nair',
      email: ORG_B_EMAIL,
      password: STRONG_PW,
    });

    expect(res.status).toBe(201);
    orgBToken = res.body.data.token;
    orgBId = res.body.data.organization.id;
    createdOrgIds.push(orgBId);
  });

  it('rejects duplicate email registration', async () => {
    if (!dbReady) return;
    const res = await request(app).post('/api/auth/register').send({
      businessName: 'Duplicate Corp',
      name: 'Dup User',
      email: ORG_A_EMAIL,
      password: STRONG_PW,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('rejects invalid login password', async () => {
    if (!dbReady) return;
    const res = await request(app).post('/api/auth/login').send({
      email: ORG_A_EMAIL,
      password: 'WrongPassword123',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('logs in Owner A and retrieves /api/auth/me', async () => {
    if (!dbReady) return;
    const loginRes = await request(app).post('/api/auth/login').send({
      email: ORG_A_EMAIL,
      password: STRONG_PW,
    });
    expect(loginRes.status).toBe(200);
    orgAToken = loginRes.body.data.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.organization.id).toBe(orgAId);
  });

  it('blocks cross-organization access when client supplies foreign organizationId', async () => {
    if (!dbReady) return;
    const res = await request(app)
      .get(`/api/organization?organizationId=${orgBId}`)
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_ACCESS_DENIED');
  });

  it('Owner A adds a Financial Analyst member and enforces RBAC', async () => {
    if (!dbReady) return;
    const addRes = await request(app)
      .post('/api/organization/members')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'Rohan Mehta',
        email: ANALYST_A_EMAIL,
        password: STRONG_PW,
        role: 'analyst',
        jobTitle: 'Senior Analyst',
      });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.member.role).toBe('analyst');
    analystAId = addRes.body.data.member.id;

    // Owner B cannot modify Org A's member
    const crossOrgRes = await request(app)
      .patch(`/api/organization/members/${analystAId}`)
      .set('Authorization', `Bearer ${orgBToken}`)
      .send({ role: 'admin' });
    expect(crossOrgRes.status).toBe(404);

    // Log in as Analyst A
    const loginRes = await request(app).post('/api/auth/login').send({
      email: ANALYST_A_EMAIL,
      password: STRONG_PW,
    });
    expect(loginRes.status).toBe(200);
    analystAToken = loginRes.body.data.token;

    // Analyst cannot view members list or audit logs
    const membersRes = await request(app)
      .get('/api/organization/members')
      .set('Authorization', `Bearer ${analystAToken}`);
    expect(membersRes.status).toBe(403);

    const auditRes = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${analystAToken}`);
    expect(auditRes.status).toBe(403);
  });

  it('Owner A can view audit logs containing no passwords or tokens', async () => {
    if (!dbReady) return;
    const res = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.logs.length).toBeGreaterThanOrEqual(2);
    const serialized = JSON.stringify(res.body.data.logs);
    expect(serialized).not.toContain(STRONG_PW);
    expect(serialized).not.toContain('passwordHash');
  });

  it('supports password reset request & completion', async () => {
    if (!dbReady) return;
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: ANALYST_A_EMAIL });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.devResetToken).toBeTruthy();

    const newPw = 'NewFinSight#2027';
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: forgotRes.body.devResetToken,
      newPassword: newPw,
    });
    expect(resetRes.status).toBe(200);

    // Old analyst token should be revoked immediately after password reset
    const revokedRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${analystAToken}`);
    expect(revokedRes.status).toBe(401);
    expect(revokedRes.body.error.code).toBe('SESSION_REVOKED');

    // Login with new password succeeds
    const reLoginRes = await request(app).post('/api/auth/login').send({
      email: ANALYST_A_EMAIL,
      password: newPw,
    });
    expect(reLoginRes.status).toBe(200);
  });

  it('revokes session token on logout', async () => {
    if (!dbReady) return;
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(logoutRes.status).toBe(200);

    const afterRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(afterRes.status).toBe(401);
    expect(afterRes.body.error.code).toBe('SESSION_REVOKED');
  });
});

import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (_req, res) => {
  const database = getDbStatus();
  const isHealthy = database.isConnected;

  res.status(200).json({
    success: true,
    service: 'FinSight AI API',
    version: '1.0.0',
    status: isHealthy ? 'healthy' : 'degraded',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: {
      status: database.state,
      connected: database.isConnected,
      name: database.name,
    },
  });
});

export default router;

import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { registerPostExtractionHook } from './jobs/documentProcessor.js';
import { indexDocumentChunks } from './services/rag/embeddingService.js';
import { registerAgentRunner } from './services/agent/conversationService.js';
import { runFinancialAgent } from './services/agent/agentService.js';

// Automatically chunk & embed documents immediately after text extraction / OCR
registerPostExtractionHook(indexDocumentChunks);

// Wire the real function-calling AI agent into /api/agent/chat
registerAgentRunner(runFinancialAgent);

let server;

const startServer = async () => {
  await connectDB();

  server = app.listen(env.port, () => {
    console.log(
      `🚀 FinSight AI Server running on http://localhost:${env.port} (${env.nodeEnv})`
    );
    console.log(`🩺 Health check: http://localhost:${env.port}/api/health`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `❌ Port ${env.port} is already in use. On macOS, AirPlay Receiver often uses port 5000. Update PORT in server/.env (e.g. PORT=5001) and VITE_API_URL in client/.env.`
      );
      process.exit(1);
    }
    throw error;
  });
};

const shutdown = async (signal) => {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      console.log('👋 Server closed cleanly.');
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer().catch((error) => {
  console.error('❌ Fatal startup error:', error);
  process.exit(1);
});

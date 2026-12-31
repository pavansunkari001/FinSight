import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  AI_PROVIDER: z.enum(['auto', 'openai', 'gemini', 'ollama']).default('auto'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().default('text-embedding-004'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434/v1'),
  OLLAMA_MODEL: z.string().default('llama3.1'),
  OLLAMA_EMBEDDING_MODEL: z.string().default('nomic-embed-text'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  VECTOR_INDEX_NAME: z.string().default('finsight_chunks_vector_index'),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  PRIVATE_STORAGE_PATH: z.string().default('./storage/private'),
  MAX_UPLOAD_FILE_SIZE_MB: z.coerce.number().positive().max(50).default(10),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  port: parsed.data.PORT,
  nodeEnv: parsed.data.NODE_ENV,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  mongodbUri: parsed.data.MONGODB_URI,
  jwtSecret: parsed.data.JWT_SECRET,
  jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
  openaiApiKey: parsed.data.OPENAI_API_KEY,
  openaiModel: parsed.data.OPENAI_MODEL,
  openaiEmbeddingModel: parsed.data.OPENAI_EMBEDDING_MODEL,
  aiProvider: parsed.data.AI_PROVIDER,
  geminiApiKey: parsed.data.GEMINI_API_KEY,
  geminiModel: parsed.data.GEMINI_MODEL,
  geminiEmbeddingModel: parsed.data.GEMINI_EMBEDDING_MODEL,
  ollamaBaseUrl: parsed.data.OLLAMA_BASE_URL,
  ollamaModel: parsed.data.OLLAMA_MODEL,
  ollamaEmbeddingModel: parsed.data.OLLAMA_EMBEDDING_MODEL,
  clientUrl: parsed.data.CLIENT_URL,
  vectorIndexName: parsed.data.VECTOR_INDEX_NAME,
  storageProvider: parsed.data.STORAGE_PROVIDER,
  privateStoragePath: parsed.data.PRIVATE_STORAGE_PATH,
  maxUploadFileSizeMb: parsed.data.MAX_UPLOAD_FILE_SIZE_MB,
};

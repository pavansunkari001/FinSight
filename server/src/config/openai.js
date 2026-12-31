import OpenAI from 'openai';
import { env } from './env.js';

const GEMINI_OPENAI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

const cachedClients = new Map();

const isValidOpenAIKey = (key) => {
  const k = String(key || '').trim();
  return Boolean(k && k.startsWith('sk-') && !k.includes('your_openai_api_key'));
};

const isValidGeminiKey = (key) => {
  const k = String(key || '').trim();
  return Boolean(k && k.length >= 20 && !k.includes('your_gemini_api_key'));
};

/**
 * Resolves the active AI provider based on AI_PROVIDER and configured keys.
 * Supports: OpenAI (Responses API), Google Gemini (free tier, OpenAI-compatible),
 * and Ollama (100% free local LLM, OpenAI-compatible).
 */
export const resolveAIProvider = (config = env) => {
  const mode = (config.aiProvider || 'auto').toLowerCase();

  const openaiSpec = isValidOpenAIKey(config.openaiApiKey)
    ? {
        provider: 'openai',
        apiKey: config.openaiApiKey.trim(),
        baseURL: undefined,
        model: config.openaiModel || 'gpt-4o-mini',
        embeddingModel: config.openaiEmbeddingModel || 'text-embedding-3-small',
      }
    : null;

  const geminiSpec = isValidGeminiKey(config.geminiApiKey)
    ? {
        provider: 'gemini',
        apiKey: config.geminiApiKey.trim(),
        baseURL: GEMINI_OPENAI_BASE_URL,
        model: config.geminiModel || 'gemini-2.5-flash',
        embeddingModel: config.geminiEmbeddingModel || 'text-embedding-004',
      }
    : null;

  const ollamaSpec = {
    provider: 'ollama',
    apiKey: 'ollama', // Ollama ignores the key value but OpenAI SDK requires a non-empty string
    baseURL: config.ollamaBaseUrl || 'http://localhost:11434/v1',
    model: config.ollamaModel || 'llama3.1',
    embeddingModel: config.ollamaEmbeddingModel || 'nomic-embed-text',
  };

  if (mode === 'openai') return openaiSpec;
  if (mode === 'gemini') return geminiSpec;
  if (mode === 'ollama') return ollamaSpec;

  // Auto priority: OpenAI -> Gemini -> null (deterministic fallback unless user opts into Ollama)
  return openaiSpec || geminiSpec || null;
};

export const getActiveAIProvider = () => resolveAIProvider(env);

export const isAIConfigured = () => Boolean(getActiveAIProvider());

// Backwards-compatible aliases
export const isOpenAIConfigured = isAIConfigured;

export const getAIClient = () => {
  const spec = getActiveAIProvider();
  if (!spec) return null;

  const cacheKey = `${spec.provider}:${spec.baseURL || 'default'}:${spec.apiKey.slice(-6)}`;
  if (!cachedClients.has(cacheKey)) {
    cachedClients.set(
      cacheKey,
      new OpenAI({
        apiKey: spec.apiKey,
        ...(spec.baseURL ? { baseURL: spec.baseURL } : {}),
        timeout: spec.provider === 'ollama' ? 60000 : 30000,
        maxRetries: spec.provider === 'ollama' ? 0 : 2,
      })
    );
  }
  return cachedClients.get(cacheKey);
};

export const getOpenAIClient = getAIClient;

/**
 * Unified single-turn text completion across OpenAI (Responses API), Gemini, and Ollama.
 */
export const generateTextCompletion = async ({ instructions, input }) => {
  const spec = getActiveAIProvider();
  const client = getAIClient();
  if (!spec || !client) return null;

  if (spec.provider === 'openai') {
    const response = await client.responses.create({
      model: spec.model,
      instructions,
      input,
    });
    return {
      text: response.output_text?.trim() || '',
      provider: spec.provider,
      model: spec.model,
    };
  }

  const completion = await client.chat.completions.create({
    model: spec.model,
    messages: [
      { role: 'system', content: instructions },
      { role: 'user', content: input },
    ],
  });

  return {
    text: completion.choices?.[0]?.message?.content?.trim() || '',
    provider: spec.provider,
    model: spec.model,
  };
};

export const EMBEDDING_DIMENSIONS = 1536; // text-embedding-3-small default
export { GEMINI_OPENAI_BASE_URL };

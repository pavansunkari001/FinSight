import { describe, it, expect } from 'vitest';
import { resolveAIProvider, GEMINI_OPENAI_BASE_URL } from '../src/config/openai.js';
import { getChatCompletionToolSpecs } from '../src/services/agent/toolRegistry.js';

describe('Multi-Provider AI Configuration (OpenAI, Gemini, Ollama)', () => {
  it('returns null in auto mode when no valid keys are set', () => {
    const spec = resolveAIProvider({
      aiProvider: 'auto',
      openaiApiKey: 'your_openai_api_key_here',
      geminiApiKey: 'your_gemini_api_key_here',
    });
    expect(spec).toBeNull();
  });

  it('selects Google Gemini via OpenAI-compatible endpoint when GEMINI_API_KEY is set', () => {
    const spec = resolveAIProvider({
      aiProvider: 'auto',
      openaiApiKey: '',
      geminiApiKey: 'AIzaSyFakeKeyForUnitTest1234567890',
      geminiModel: 'gemini-2.5-flash',
      geminiEmbeddingModel: 'text-embedding-004',
    });
    expect(spec.provider).toBe('gemini');
    expect(spec.baseURL).toBe(GEMINI_OPENAI_BASE_URL);
    expect(spec.model).toBe('gemini-2.5-flash');
    expect(spec.embeddingModel).toBe('text-embedding-004');
  });

  it('selects local Ollama when AI_PROVIDER=ollama', () => {
    const spec = resolveAIProvider({
      aiProvider: 'ollama',
      ollamaBaseUrl: 'http://localhost:11434/v1',
      ollamaModel: 'llama3.1',
      ollamaEmbeddingModel: 'nomic-embed-text',
    });
    expect(spec.provider).toBe('ollama');
    expect(spec.baseURL).toBe('http://localhost:11434/v1');
    expect(spec.model).toBe('llama3.1');
  });

  it('formats all 8 agent tools for Chat Completions (Gemini/Ollama)', () => {
    const tools = getChatCompletionToolSpecs();
    expect(tools).toHaveLength(8);
    expect(tools[0].type).toBe('function');
    expect(tools[0].function).toHaveProperty('name');
    expect(tools[0].function).toHaveProperty('parameters');
  });
});

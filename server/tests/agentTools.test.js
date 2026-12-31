import { describe, it, expect } from 'vitest';
import { TOOL_DEFINITIONS, getOpenAIToolSpecs } from '../src/services/agent/toolRegistry.js';
import { executeTool } from '../src/services/agent/toolExecutor.js';

describe('Phase 8 AI Agent Tool Registry & Executor Safety', () => {
  it('registers all 8 required read-only financial agent tools with valid JSON schemas', () => {
    const requiredTools = [
      'get_financial_summary',
      'compare_expenses',
      'compare_revenue',
      'get_cash_flow',
      'find_overdue_invoices',
      'search_financial_documents',
      'detect_anomalies',
      'generate_financial_report',
    ];

    const specs = getOpenAIToolSpecs();
    expect(specs.length).toBe(8);
    for (const name of requiredTools) {
      expect(TOOL_DEFINITIONS[name]).toBeDefined();
      const spec = specs.find((s) => s.name === name);
      expect(spec.type).toBe('function');
      expect(spec.description.length).toBeGreaterThan(20);
      expect(spec.parameters.type).toBe('object');
      expect(spec.parameters.additionalProperties).toBe(false);
    }
  });

  it('rejects unapproved / unknown tool names', async () => {
    const res = await executeTool('drop_database', {}, {
      organizationId: '000000000000000000000001',
      user: { role: 'owner' },
    });
    expect(res.ok).toBe(false);
    expect(res.activity.status).toBe('error');
    expect(res.error).toContain('Unknown or unapproved tool');
  });

  it('rejects invalid tool arguments via Zod before touching any service', async () => {
    const res = await executeTool(
      'search_financial_documents',
      { query: 'a', limit: 999 },
      {
        organizationId: '000000000000000000000001',
        user: { role: 'owner' },
      }
    );
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Invalid tool arguments');
  });
});

import { getActiveAIProvider, getAIClient } from '../../config/openai.js';
import { buildFinancialAgentPrompt } from './systemPrompt.js';
import { getChatCompletionToolSpecs, getOpenAIToolSpecs } from './toolRegistry.js';
import { executeTool } from './toolExecutor.js';

const MAX_TOOL_STEPS = 5;

const dedupeCitations = (citations) => {
  const seen = new Set();
  const out = [];
  for (const c of citations) {
    const key = `${c.documentId}:${c.pageNumber}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
};

/**
 * Deterministic tool router used when no AI provider is configured yet.
 * Still executes real approved backend tools & returns exact database figures!
 */
const runLocalDeterministicFallback = async ({
  organizationId,
  organization,
  user,
  question,
  documentType,
  reasonNote = null,
}) => {
  const q = String(question || '').toLowerCase();
  const currency = organization?.currency || 'INR';
  const ctx = { organizationId, organization, user };
  const toolActivity = [];
  const citations = [];
  const sections = [];

  const fmt = (n) =>
    `${currency} ${Number(n ?? 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const period = q.includes('last month')
    ? 'last_month'
    : q.includes('quarter')
      ? 'this_quarter'
      : q.includes('year')
        ? 'this_year'
        : 'this_month';

  if (q.includes('overdue') || q.includes('unpaid') || q.includes('invoice')) {
    const res = await executeTool('find_overdue_invoices', {}, ctx);
    toolActivity.push(res.activity);
    if (res.ok) {
      const top = res.data.invoices
        .slice(0, 5)
        .map(
          (i) =>
            `- **${i.invoiceNumber}** (${i.partyName}): ${fmt(i.balanceDue)} — ${i.daysOverdue} day(s) overdue`
        )
        .join('\n');
      sections.push(
        `**Overdue Invoices (${res.data.count})**: Total overdue **${fmt(res.data.totalOverdueAmount)}** (Receivables: ${fmt(res.data.totalOverdueReceivables)}, Payables: ${fmt(res.data.totalOverduePayables)}).${top ? `\n${top}` : ''}`
      );
    }
  }

  if (q.includes('expense') || q.includes('spend') || q.includes('cost') || q.includes('why did')) {
    const res = await executeTool('compare_expenses', { period }, ctx);
    toolActivity.push(res.activity);
    if (res.ok) {
      const pct = res.data.comparison.percentageChange;
      sections.push(
        `**Expense Comparison (${res.data.period.label})**:\n- Current: **${fmt(res.data.totals.totalExpenses)}**\n- Previous: ${fmt(res.data.comparison.previousAmount)}\n- Change: ${fmt(res.data.comparison.absoluteChange)}${pct !== null ? ` (${pct.toFixed(1)}%)` : ''}\n- Analysis: ${res.data.driverSummary}`
      );
    }
  }

  if (q.includes('cash') || q.includes('flow') || q.includes('liquidity')) {
    const res = await executeTool('get_cash_flow', { period }, ctx);
    toolActivity.push(res.activity);
    if (res.ok) {
      sections.push(
        `**Cash-Flow Snapshot (${res.data.period.label})**:\n- Inflow: **${fmt(res.data.totalInflow)}**\n- Outflow: **${fmt(res.data.totalOutflow)}**\n- Net Cash Flow: **${fmt(res.data.netCashFlow)}**\n- All-Time Cash Balance: **${fmt(res.data.allTimeCashBalance)}**\n- Receivables: ${fmt(res.data.outstandingReceivables)} | Payables: ${fmt(res.data.upcomingPayables)}`
      );
    }
  }

  if (q.includes('anomal') || q.includes('unusual') || q.includes('duplicate') || q.includes('risk')) {
    const res = await executeTool('detect_anomalies', { limit: 5 }, ctx);
    toolActivity.push(res.activity);
    if (res.ok) {
      const list = res.data.alerts
        .map(
          (a) =>
            `- **${a.transactionId}** (${a.type.replace(/_/g, ' ')}): ${fmt(a.amount)} — ${a.explanation}`
        )
        .join('\n');
      sections.push(
        `**Anomaly Review Alerts (${res.data.flaggedCount} flagged)**:\n${list || 'No unusual transactions detected.'}\n_${res.data.disclaimer}_`
      );
    }
  }

  if (
    q.includes('document') ||
    q.includes('pdf') ||
    q.includes('statement') ||
    q.includes('summarize') ||
    q.includes('report')
  ) {
    const res = await executeTool(
      'search_financial_documents',
      { query: question, documentType, limit: 4 },
      ctx
    );
    toolActivity.push(res.activity);
    if (res.ok && res.data.chunks.length > 0) {
      citations.push(...res.citations);
      const excerpts = res.data.chunks
        .slice(0, 2)
        .map((c) => `- **[${c.documentName}, Page ${c.pageNumber}]**: ${c.text.slice(0, 220)}...`)
        .join('\n');
      sections.push(`**Relevant Document Excerpts**:\n${excerpts}`);
    }
  }

  if (sections.length === 0 || q.includes('revenue') || q.includes('profit') || q.includes('summary')) {
    const res = await executeTool('get_financial_summary', { period }, ctx);
    toolActivity.push(res.activity);
    if (res.ok) {
      const k = res.data.kpis;
      sections.unshift(
        `**Financial Summary (${res.data.period.label})**:\n- Net Revenue: **${fmt(k.totalRevenue)}**\n- Total Expenses: **${fmt(k.totalExpenses)}**\n- Net Profit: **${fmt(k.netProfit)}**${k.profitMarginPct !== null ? ` (${k.profitMarginPct.toFixed(1)}% margin)` : ''}\n- Cash Balance: **${fmt(k.cashBalance)}**\n- Overdue Invoices: ${k.overdueInvoices} (${fmt(k.overdueAmount || 0)})`
      );
    }
  }

  sections.push(
    reasonNote ||
      `_Note: No AI provider key is configured yet — these exact figures were calculated directly by FinSight AI backend tools. Add \`GEMINI_API_KEY\` (free tier), \`OPENAI_API_KEY\`, or \`AI_PROVIDER=ollama\` in \`server/.env\` for full conversational reasoning._`
  );

  return {
    content: sections.join('\n\n'),
    citations: dedupeCitations(citations),
    toolActivity,
    meta: {
      retrievalMode: 'agent_tool_fallback',
      hasSufficientEvidence: true,
      modelUsed: null,
    },
  };
};

/**
 * Function-calling agent loop using OpenAI Responses API.
 */
const runOpenAIResponsesAgent = async (client, spec, { instructions, history, userPrompt, ctx }) => {
  const tools = getOpenAIToolSpecs();
  const toolActivity = [];
  const collectedCitations = [];

  const inputItems = [
    ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userPrompt },
  ];

  let response = await client.responses.create({
    model: spec.model,
    instructions,
    input: inputItems,
    tools,
  });

  for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
    const functionCalls = (response.output || []).filter((item) => item.type === 'function_call');
    if (functionCalls.length === 0) break;

    const toolOutputs = [];
    for (const call of functionCalls) {
      let parsedArgs = {};
      try {
        parsedArgs = call.arguments ? JSON.parse(call.arguments) : {};
      } catch {
        parsedArgs = {};
      }

      const execution = await executeTool(call.name, parsedArgs, ctx);
      toolActivity.push(execution.activity);
      if (execution.citations?.length) collectedCitations.push(...execution.citations);

      toolOutputs.push({
        type: 'function_call_output',
        call_id: call.call_id,
        output: JSON.stringify(execution.ok ? execution.data : { error: execution.error }),
      });
    }

    response = await client.responses.create({
      model: spec.model,
      instructions,
      previous_response_id: response.id,
      input: toolOutputs,
      tools,
    });
  }

  return {
    content:
      response.output_text?.trim() ||
      'I gathered the requested financial data, but could not generate a final summary. Please try rephrasing.',
    citations: dedupeCitations(collectedCitations),
    toolActivity,
    meta: {
      retrievalMode: 'openai_agent_responses_api',
      hasSufficientEvidence: true,
      modelUsed: `${spec.provider}:${spec.model}`,
    },
  };
};

/**
 * Function-calling agent loop using OpenAI-compatible Chat Completions API
 * (Google Gemini API free tier & local Ollama models).
 */
const runChatCompletionsAgent = async (client, spec, { instructions, history, userPrompt, ctx }) => {
  const tools = getChatCompletionToolSpecs();
  const toolActivity = [];
  const collectedCitations = [];

  const messages = [
    { role: 'system', content: instructions },
    ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userPrompt },
  ];

  let finalText = '';

  for (let step = 0; step < MAX_TOOL_STEPS; step += 1) {
    const completion = await client.chat.completions.create({
      model: spec.model,
      messages,
      tools,
      tool_choice: 'auto',
    });

    const msg = completion.choices?.[0]?.message;
    if (!msg) break;

    const toolCalls = msg.tool_calls || [];
    if (toolCalls.length === 0) {
      finalText = msg.content?.trim() || '';
      break;
    }

    messages.push({
      role: 'assistant',
      content: msg.content || '',
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      let parsedArgs = {};
      try {
        parsedArgs = call.function?.arguments ? JSON.parse(call.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }

      const execution = await executeTool(call.function?.name, parsedArgs, ctx);
      toolActivity.push(execution.activity);
      if (execution.citations?.length) collectedCitations.push(...execution.citations);

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(execution.ok ? execution.data : { error: execution.error }),
      });
    }
  }

  // If the model hit MAX_TOOL_STEPS without final prose, ask for a final summary without tools
  if (!finalText) {
    const summaryCompletion = await client.chat.completions.create({
      model: spec.model,
      messages: [
        ...messages,
        {
          role: 'user',
          content: 'Please summarize your findings clearly using only the tool results above.',
        },
      ],
    });
    finalText = summaryCompletion.choices?.[0]?.message?.content?.trim() || '';
  }

  return {
    content:
      finalText ||
      'I gathered the requested financial data, but could not generate a final summary. Please try rephrasing.',
    citations: dedupeCitations(collectedCitations),
    toolActivity,
    meta: {
      retrievalMode: `${spec.provider}_agent_chat_completions`,
      hasSufficientEvidence: true,
      modelUsed: `${spec.provider}:${spec.model}`,
    },
  };
};

/**
 * Main AI Agent runner supporting OpenAI, Google Gemini, and Ollama.
 */
export const runFinancialAgent = async ({
  organizationId,
  organization,
  user,
  question,
  history = [],
  documentType,
}) => {
  const spec = getActiveAIProvider();
  const client = getAIClient();

  if (!spec || !client) {
    return runLocalDeterministicFallback({
      organizationId,
      organization,
      user,
      question,
      documentType,
    });
  }

  const instructions = buildFinancialAgentPrompt(organization, user);
  const userPrompt = documentType
    ? `${question} (Focus document filter: ${documentType})`
    : question;
  const ctx = { organizationId, organization, user };

  try {
    if (spec.provider === 'openai') {
      return await runOpenAIResponsesAgent(client, spec, {
        instructions,
        history,
        userPrompt,
        ctx,
      });
    }

    return await runChatCompletionsAgent(client, spec, {
      instructions,
      history,
      userPrompt,
      ctx,
    });
  } catch (err) {
    console.warn(`⚠️  ${spec.provider} agent call failed (${err.message}); falling back to deterministic tools.`);
    return runLocalDeterministicFallback({
      organizationId,
      organization,
      user,
      question,
      documentType,
      reasonNote: `_Note: The configured provider (\`${spec.provider}:${spec.model}\`) returned an error (${err.message.slice(0, 140)}). Falling back to exact deterministic backend tool output._`,
    });
  }
};

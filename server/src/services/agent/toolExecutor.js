import { ROLE_PERMISSIONS } from '../../utils/constants.js';
import { TOOL_DEFINITIONS } from './toolRegistry.js';

const TOOL_TIMEOUT_MS = 10000;

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Tool "${label}" timed out after ${ms}ms`)), ms)
    ),
  ]);

/**
 * Safely validates, authorizes, executes, and times an approved read-only AI tool.
 * Organization scope is strictly injected from the authenticated server context.
 */
export const executeTool = async (toolName, rawArgs = {}, context = {}) => {
  const startedAt = Date.now();
  const tool = TOOL_DEFINITIONS[toolName];

  if (!tool) {
    return {
      ok: false,
      error: `Unknown or unapproved tool: "${toolName}"`,
      activity: {
        toolName,
        status: 'error',
        args: rawArgs,
        summary: 'Rejected unapproved tool call',
        durationMs: Date.now() - startedAt,
      },
    };
  }

  // Enforce RBAC permission for the authenticated user
  const userPermissions = ROLE_PERMISSIONS[context.user?.role] || [];
  if (tool.requiredPermission && !userPermissions.includes(tool.requiredPermission)) {
    return {
      ok: false,
      error: `User role "${context.user?.role}" lacks permission "${tool.requiredPermission}" for tool "${toolName}"`,
      activity: {
        toolName,
        status: 'error',
        args: {},
        summary: `Permission denied (${tool.requiredPermission})`,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  // Strictly validate input schema with Zod
  const parsedArgs = tool.validator.safeParse(rawArgs ?? {});
  if (!parsedArgs.success) {
    const issueMsg = parsedArgs.error.issues
      .map((i) => `${i.path.join('.') || 'input'}: ${i.message}`)
      .join('; ');
    return {
      ok: false,
      error: `Invalid tool arguments: ${issueMsg}`,
      activity: {
        toolName,
        status: 'error',
        args: rawArgs,
        summary: `Validation failed: ${issueMsg}`,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  try {
    const result = await withTimeout(
      tool.execute(parsedArgs.data, {
        organizationId: context.organizationId,
        organization: context.organization,
        user: context.user,
      }),
      TOOL_TIMEOUT_MS,
      toolName
    );

    return {
      ok: true,
      data: result.data,
      citations: result.citations || [],
      summary: result.summary || 'Completed',
      activity: {
        toolName,
        status: 'success',
        args: parsedArgs.data,
        summary: result.summary || 'Completed',
        durationMs: Date.now() - startedAt,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Tool execution error',
      activity: {
        toolName,
        status: 'error',
        args: parsedArgs.data,
        summary: `Error: ${err.message}`,
        durationMs: Date.now() - startedAt,
      },
    };
  }
};

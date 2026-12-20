import type { ErrorHandler } from 'hono';
import { ZodError } from 'zod';
import type { AppEnv } from '../types.js';
import { fail } from '../utils/response.js';

export const onErrorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return fail(c, 'Validation failed', 400, errors);
  }

  const reqId = c.get('requestId') ?? 'unknown';
  console.error(`[CivicPulse Error] requestId=${reqId}`, err instanceof Error ? err.message : String(err));

  return fail(c, 'An unexpected server error occurred. Please try again.', 500, [
    { message: `Reference ID: ${reqId}` },
  ]);
};

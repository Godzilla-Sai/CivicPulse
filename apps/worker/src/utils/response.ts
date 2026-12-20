import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorDetail, ApiErrorResponse, ApiSuccessResponse } from '@civicpulse/shared';

export function ok<T>(c: Context, data: T, message = 'Success', status: ContentfulStatusCode = 200) {
  const body: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
  };
  return c.json(body, status);
}

export function fail(
  c: Context,
  message: string,
  status: ContentfulStatusCode = 400,
  errors: ApiErrorDetail[] = [],
) {
  const body: ApiErrorResponse = {
    success: false,
    message,
    errors,
  };
  return c.json(body, status);
}

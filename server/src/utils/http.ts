import type { ZodType } from 'zod';
import type { ValidationIssue } from '../../../shared/types';

export class HttpError extends Error {
  readonly status: number;
  readonly details?: ValidationIssue[];

  constructor(status: number, message: string, details?: ValidationIssue[]) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

/** Validate untrusted input with Zod and throw a clear 400 error on failure. */
export function parse<T>(schema: ZodType<T>, data: unknown, message = 'Validation failed'): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(400, message, details);
  }
  return result.data;
}

export function pgErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return undefined;
}

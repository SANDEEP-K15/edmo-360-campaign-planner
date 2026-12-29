/** An expected failure with an HTTP status. Anything else that is thrown becomes a 500. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * Use this instead of `instanceof AppError`. Next.js bundles pages and API routes separately,
 * so each has its own copy of the class, and an error from the shared service may use the other copy.
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof Error && error.name === 'AppError';
}

export const errors = {
  unauthenticated: () => new AppError(401, 'UNAUTHENTICATED', 'Choose a user to continue.'),
  forbidden: () => new AppError(403, 'FORBIDDEN', 'Your role cannot use the campaign planner.'),
  notFound: (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found.`),
  invalid: (message: string, details?: unknown) => new AppError(400, 'INVALID_REQUEST', message, details),
  wrongStage: (message: string) => new AppError(409, 'WRONG_STAGE', message),
  stale: () => new AppError(409, 'STALE', 'This changed since you last saw it. Review the latest version and try again.'),
  /** The request is well-formed but a gate or compliance check refuses it. */
  blocked: (code: 'PLAN_BLOCKED' | 'CHECKS_FAILED' | 'LAUNCH_BLOCKED', message: string, details: unknown) =>
    new AppError(422, code, message, details),
  misconfigured: (message: string) => new AppError(503, 'MISCONFIGURED', message),
};

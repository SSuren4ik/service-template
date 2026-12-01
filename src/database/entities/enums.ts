/**
 * Domain values shared by entities and use-cases.
 * Stored as plain varchar columns: values are validated in code, not by the DB enum.
 */

/**
 * Statuses of a long-running operation. The template keeps one generic set;
 * a concrete service replaces it with its own state machine.
 */
export const OPERATION_STATUSES = [
  'pending',
  'processing',
  'succeeded',
  'failed',
] as const;

export type OperationStatus = (typeof OPERATION_STATUSES)[number];

/** Local statuses after which an operation is never changed again. */
export const TERMINAL_OPERATION_STATUSES: readonly OperationStatus[] = [
  'succeeded',
  'failed',
];

/**
 * Idempotency scopes: endpoint families that share one key namespace. Every
 * write endpoint of the service defines its own scope.
 */
export const IDEMPOTENCY_SCOPES = ['example'] as const;

export type IdempotencyScope = string;

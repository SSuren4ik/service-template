/**
 * Arithmetic of the provider `transactions/list` walk (039, ADR-007).
 *
 * The walk has two phases:
 * 1. the tail catch-up (`order=asc`) resumes from the saved cursor and moves
 *    towards the newest transaction, so an old `processing` operation cannot stay
 *    outside the scanned window forever;
 * 2. the newest pages (`order=desc`) are read as before.
 *
 * The cursor is the number of oldest transactions already passed in `asc`
 * order. The provider appends new rows at the end of that order, so the
 * position is stable and a page can be resumed after a restart.
 */

/** Default cap on transactions the tail catch-up reads in one cycle. */
export const DEFAULT_CATCHUP_LIMIT = 2_000;

/** Cursor key of the polling worker. */
export const POLLING_SCAN_CURSOR_KEY = 'polling';

/**
 * Cursor key of the reconciliation worker (040). It is separate on purpose:
 * the two workers must not compete for one position.
 */
export const RECONCILIATION_SCAN_CURSOR_KEY = 'reconciliation';

/**
 * How many backfill pages one cycle may read: the limit is expressed in
 * transactions, the provider pages in rows.
 */
export function catchUpPageBudget(
  pageSize: number,
  catchUpLimit: number,
): number {
  const size = Math.max(1, pageSize);
  const limit = Math.max(1, catchUpLimit);
  return Math.max(1, Math.ceil(limit / size));
}

/**
 * Cursor position after a page: the old position plus the rows actually
 * returned. It only advances after the page has been processed, so a page is
 * never skipped.
 */
export function nextBackfillOffset(position: number, pageRows: number): number {
  return Math.max(0, position) + Math.max(0, pageRows);
}

/** A short page means the walk reached the newest transaction. */
export function isTailCaughtUp(pageRows: number, pageSize: number): boolean {
  return pageRows < Math.max(1, pageSize);
}

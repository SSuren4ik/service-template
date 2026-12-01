export interface HealthResponse {
  status: 'ok';
  uptime: number;
  timestamp: string;
  /** Version from `package.json`, fixed at process start. */
  version: string;
}

export type ReadinessStatus = 'ready' | 'not_ready';
export type DatabaseReadiness = 'ok' | 'down';

/** `GET /health/ready`: liveness is separate, readiness may depend on the DB. */
export interface ReadinessResponse {
  status: ReadinessStatus;
  database: DatabaseReadiness;
}

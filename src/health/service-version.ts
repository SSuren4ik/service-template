import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Service version reported by `GET /health` (issues/043).
 *
 * Read once at process start, never per request: the file lives next to the
 * compiled entry point both locally (`src/health` -> repo root) and in the
 * runtime image (`dist/health` -> `/home/node/app`), where `package.json` is
 * copied by the Dockerfile.
 */
function loadServiceVersion(): string {
  try {
    const raw = readFileSync(
      join(__dirname, '..', '..', 'package.json'),
      'utf8',
    );
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      typeof (parsed as { version: unknown }).version === 'string' &&
      (parsed as { version: string }).version.length > 0
    ) {
      return (parsed as { version: string }).version;
    }
  } catch {
    // A missing or malformed package.json must not break the liveness probe.
  }
  return 'unknown';
}

export const SERVICE_VERSION: string = loadServiceVersion();

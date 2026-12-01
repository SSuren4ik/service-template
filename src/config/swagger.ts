import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

const HMAC_NOTE =
  'All /v1 routes require X-Api-Key, X-Signature-Version: 2, X-Timestamp ' +
  '(unix seconds) and X-Signature = hex HMAC-SHA256(secret, canonical string). ' +
  'The canonical string is five newline-separated parts: METHOD, path without ' +
  'query, query parameters sorted by name, timestamp in seconds and the ' +
  'SHA-256 of the exact body bytes. Swagger UI cannot compute the signature ' +
  'automatically: calculate it outside and paste it into Authorize.';

/** Builds the OpenAPI 3 document; shared by runtime setup and tests. */
export function createOpenApiDocument(app: INestApplication) {
  const serviceName =
    app.get(ConfigService).get<string>('app.serviceName') ?? 'service';

  const config = new DocumentBuilder()
    .setTitle(serviceName)
    .setDescription(
      'Platform-facing service. Replace this description with the contract ' +
        'of the concrete service.\n\n' +
        HMAC_NOTE,
    )
    .setVersion('0.1.0')
    .addTag('health', 'Liveness and readiness')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-Api-Key',
        description: 'Platform API key (PLATFORM_API_KEY).',
      },
      'platform-api-key',
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-Signature-Version',
        description: 'Must be "2"; requests without it are rejected.',
      },
      'platform-signature-version',
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-Timestamp',
        description:
          'Unix seconds; checked against PLATFORM_HMAC_WINDOW_SECONDS.',
      },
      'platform-timestamp',
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'X-Signature',
        description:
          'hex HMAC-SHA256(PLATFORM_HMAC_SECRET, canonical v2 string).',
      },
      'platform-signature',
    )
    .build();

  return SwaggerModule.createDocument(app, config);
}

/**
 * Serves Swagger UI at `/docs` and the raw OpenAPI JSON at `/docs-json`.
 *
 * These routes are internal: the reverse proxy publishes only `/v1/*` and
 * `/health`, so `/docs` is not reachable from the public hostname.
 */
export function setupSwagger(app: INestApplication): void {
  SwaggerModule.setup('docs', app, createOpenApiDocument(app), {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: { persistAuthorization: true },
  });
}

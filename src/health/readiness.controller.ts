import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { DatabaseHealthService } from '../database/database-health.service';
import type { DatabaseReadiness, ReadinessResponse } from './health.types';

/**
 * Readiness for an orchestrator/load balancer (internal route).
 *
 * Unlike liveness (`/health`), readiness is allowed to depend on Postgres:
 * `503` means "do not route traffic here yet".
 */
@ApiTags('health')
@Controller('health')
export class ReadinessController {
  constructor(private readonly database: DatabaseHealthService) {}

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe',
    description: 'Pings Postgres; 503 when the database is not reachable.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        status: 'ready',
        database: 'ok',
      },
    },
  })
  @ApiServiceUnavailableResponse({
    schema: {
      example: {
        status: 'not_ready',
        database: 'down',
      },
    },
  })
  async check(
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReadinessResponse> {
    const database: DatabaseReadiness = (await this.database.ping())
      ? 'ok'
      : 'down';

    const ready = database === 'ok';
    response.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      status: ready ? 'ready' : 'not_ready',
      database,
    };
  }
}

import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from './health.types';
import { SERVICE_VERSION } from './service-version';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({
    summary: 'Liveness probe',
    description:
      'Always 200 while the process is up; does not touch the DB. Reports the deployed version.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        status: 'ok',
        uptime: 120,
        timestamp: '2026-11-24T10:00:00.000Z',
        version: '0.1.0',
      },
    },
  })
  check(): HealthResponse {
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      version: SERVICE_VERSION,
    };
  }
}

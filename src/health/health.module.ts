import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

/**
 * Liveness only. Kept free of Database imports so `/health` stays cheap
 * and can be tested without infrastructure.
 */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}

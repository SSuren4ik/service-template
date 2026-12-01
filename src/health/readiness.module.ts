import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ReadinessController } from './readiness.controller';

/**
 * Readiness needs Postgres, so it lives in its own module: importing it does
 * not make liveness depend on the database.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [ReadinessController],
})
export class ReadinessModule {}

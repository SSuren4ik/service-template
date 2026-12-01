import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from './common/logger/logger.module';
import { configLoads } from './config/configuration';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { ExampleModule } from './example/example.module';
import { HealthModule } from './health/health.module';
import { ReadinessModule } from './health/readiness.module';
import { SecurityModule } from './security/security.module';

/**
 * Composition root: every module of the service is imported here, and only
 * here. Feature modules never import each other directly - they depend on
 * `DatabaseModule`, `SecurityModule` and on their own use-cases.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: configLoads,
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    LoggerModule,
    DatabaseModule,
    HealthModule,
    ReadinessModule,
    SecurityModule,
    ExampleModule,
  ],
})
export class AppModule {}

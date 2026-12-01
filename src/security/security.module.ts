import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { IdempotencyService } from './idempotency.service';
import { PlatformAuthGuard } from './platform-auth.guard';
import { PlatformSignatureService } from './platform-signature.service';

/**
 * Inbound security of the platform facade: request signature guard and
 * idempotency. Feature modules import this module and use
 * `@UseGuards(PlatformAuthGuard)` plus `IdempotencyService.execute()`.
 */
@Module({
  imports: [DatabaseModule],
  providers: [PlatformSignatureService, PlatformAuthGuard, IdempotencyService],
  exports: [PlatformSignatureService, PlatformAuthGuard, IdempotencyService],
})
export class SecurityModule {}

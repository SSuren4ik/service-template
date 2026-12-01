import { Module } from '@nestjs/common';
import { SecurityModule } from '../security/security.module';
import { ExampleController } from './example.controller';
import { ExampleService } from './example.service';

/**
 * Example feature module: controller + use-case, nothing else.
 *
 * A concrete service replaces this module with its own feature modules; the
 * shape (module, controller, use-case service, types) stays the same.
 */
@Module({
  imports: [SecurityModule],
  controllers: [ExampleController],
  providers: [ExampleService],
})
export class ExampleModule {}

import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { IdempotencyService } from '../security/idempotency.service';
import { PlatformAuthGuard } from '../security/platform-auth.guard';
import { ExampleService } from './example.service';
import { CreateExampleDto, type ExampleQuote } from './example.types';

/**
 * Example controller: the only place that knows about HTTP.
 *
 * Every route is behind `PlatformAuthGuard`, so the platform has to sign the
 * request. The controller does no business logic: it validates the input,
 * calls the use-case and returns its result.
 */
@ApiTags('example')
@Controller('v1/examples')
@UseGuards(PlatformAuthGuard)
export class ExampleController {
  constructor(
    private readonly examples: ExampleService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get(':id')
  @ApiOperation({
    summary: 'Example read',
    description: 'Signed platform request; shows the use-case shape.',
  })
  get(@Param('id') id: string): ExampleQuote {
    return this.examples.quote(id, '10.00');
  }

  @Post()
  @ApiOperation({
    summary: 'Idempotent example write',
    description:
      'The same key with the same body replays the stored response; the same ' +
      'key with another body is a conflict.',
  })
  async create(
    @Body() body: CreateExampleDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ExampleQuote> {
    const outcome = await this.idempotency.execute(
      'example',
      body.id,
      { id: body.id, amount_usd: body.amount_usd },
      async () => ({
        statusCode: 201,
        body: this.examples.quote(body.id, body.amount_usd),
      }),
    );

    // The stored status code is replayed as well, so a repeated request is
    // byte-identical to the first one.
    response.status(outcome.statusCode);
    return outcome.body;
  }
}

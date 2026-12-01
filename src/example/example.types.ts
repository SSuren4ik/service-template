import { IsString, Matches } from 'class-validator';

/** Body of the idempotent example write. */
export class CreateExampleDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, {
    message: 'id must be 1-64 latin letters, digits, dash or underscore',
  })
  id!: string;

  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,6})?$/, {
    message: 'amount_usd must be a decimal with up to 6 fraction digits',
  })
  amount_usd!: string;
}

/**
 * Response of the example endpoints.
 *
 * A type alias (not an interface) on purpose: the idempotency service stores
 * the response as `Record<string, unknown>`, and only type aliases carry the
 * implicit index signature that makes this assignable.
 */
export type ExampleQuote = {
  id: string;
  amount_usd: string;
  fee_usd: string;
  total_usd: string;
};

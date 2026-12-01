import { Injectable } from '@nestjs/common';
import { DomainError } from '../common/errors/domain.error';
import { addDecimals, normalizeDecimal } from '../common/money/decimal';
import type { ExampleQuote } from './example.types';

const SCALE = 6;
const FEE_USD = '0.01';
const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,6})?$/;

/**
 * Example use-case: a pure domain service without HTTP or framework types.
 *
 * It throws `DomainError` for expected failures; `DomainExceptionFilter`
 * turns them into `{ code, message }` responses. Delete this module when the
 * real feature arrives - it exists to show the shape of a use-case.
 */
@Injectable()
export class ExampleService {
  quote(id: string, amountUsd: string): ExampleQuote {
    if (!AMOUNT_PATTERN.test(amountUsd)) {
      throw new DomainError({
        code: 'INVALID_AMOUNT',
        httpStatus: 400,
        message: 'amount_usd must be a decimal with up to 6 fraction digits',
      });
    }

    // Money is never float math: every amount goes through the decimal
    // helpers, so the 6th fraction digit is decided by integer arithmetic.
    const amount = normalizeDecimal(amountUsd, SCALE);
    const fee = normalizeDecimal(FEE_USD, SCALE);
    const total = addDecimals(amount, fee, SCALE);

    return {
      id,
      amount_usd: amount,
      fee_usd: fee,
      total_usd: total,
    };
  }
}

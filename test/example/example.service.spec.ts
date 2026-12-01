import { DomainError } from '../../src/common/errors/domain.error';
import { ExampleService } from '../../src/example/example.service';

describe('ExampleService', () => {
  const service = new ExampleService();

  it('computes the total as amount plus fee', () => {
    const quote = service.quote('demo-1', '10.00');

    expect(quote).toEqual({
      id: 'demo-1',
      amount_usd: '10.000000',
      fee_usd: '0.010000',
      total_usd: '10.010000',
    });
  });

  it('keeps the fraction digits exact', () => {
    const quote = service.quote('demo-2', '0.1');

    expect(quote.total_usd).toBe('0.110000');
  });

  it('throws a domain error for an invalid amount', () => {
    expect(() => service.quote('demo-3', 'ten')).toThrow(DomainError);

    try {
      service.quote('demo-3', 'ten');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe('INVALID_AMOUNT');
      expect((error as DomainError).httpStatus).toBe(400);
    }
  });
});

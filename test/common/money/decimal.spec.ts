import {
  addDecimals,
  compareDecimals,
  divideDecimals,
  equalDecimals,
  normalizeDecimal,
} from '@/common/money/decimal';

describe('decimal money helpers', () => {
  it('normalizes provider numbers without exponent notation', () => {
    expect(normalizeDecimal(3_500_000, 6)).toBe('3500000.000000');
    expect(normalizeDecimal(0.03141592, 10)).toBe('0.0314159200');
    expect(normalizeDecimal(5e-7, 6)).toBe('0.000001');
    expect(normalizeDecimal('12.5', 6)).toBe('12.500000');
  });

  it('adds without float artifacts', () => {
    expect(addDecimals(0.1, 0.2, 6)).toBe('0.300000');
    expect(addDecimals('135.69', '2.7138', 6)).toBe('138.403800');
  });

  it('divides and rounds half away from zero', () => {
    expect(divideDecimals('1', '0.03141592', 10)).toBe('31.8309952406');
    expect(divideDecimals('2.7138', '0.03141592', 6)).toBe('86.382955');
    expect(divideDecimals('1', '3', 6)).toBe('0.333333');
    expect(divideDecimals('2', '3', 6)).toBe('0.666667');
  });

  it('compares values after rounding to the same scale', () => {
    expect(equalDecimals(3_500_000, '3500000.000', 6)).toBe(true);
    expect(equalDecimals(3_500_000, 3_500_000.1, 6)).toBe(false);
  });

  it('compares decimals exactly without rounding', () => {
    expect(compareDecimals('138.403800', '138.4038')).toBe(0);
    expect(compareDecimals('138.403800', '138.403801')).toBe(-1);
    expect(compareDecimals('138.403801', '138.403800')).toBe(1);
    expect(compareDecimals('0', '0.000001')).toBe(-1);
    expect(compareDecimals(4999.886759, '4999.886759')).toBe(0);
    expect(compareDecimals('100', '99.999999')).toBe(1);
  });

  it('rejects division by zero and malformed values', () => {
    expect(() => divideDecimals('1', '0', 6)).toThrow(/division by zero/);
    expect(() => normalizeDecimal('not-a-number', 6)).toThrow(
      /Invalid decimal/,
    );
    expect(() => normalizeDecimal(Number.NaN, 6)).toThrow(/finite/);
  });
});

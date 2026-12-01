/**
 * Fixed-point decimal arithmetic for money.
 *
 * Amounts and rates are computed from JSON numbers received from a provider, but
 * float math must not decide the 6th decimal of a transfer. Everything is
 * converted to scaled `BigInt` units, rounded half away from zero and printed
 * back as a string: no exponent notation, no `0.30000000000000004`.
 */

const DECIMAL_PATTERN = /^([+-])?(\d+)(?:\.(\d+))?$/;

interface ScaledDecimal {
  /** Integer value multiplied by 10^scale. */
  units: bigint;
  scale: number;
}

/** Expands `1e-7`-style numbers into a plain decimal string. */
function toPlainString(value: number | string): string {
  if (typeof value === 'string') return value.trim();

  if (!Number.isFinite(value)) {
    throw new Error(`Decimal value must be finite, got ${String(value)}`);
  }

  const text = String(value);
  if (!/e/i.test(text)) return text;

  const [mantissa, exponentText] = text.toLowerCase().split('e');
  const exponent = Number(exponentText);
  const negative = mantissa.startsWith('-');
  const [integerPart, fractionPart = ''] = mantissa
    .replace(/^[+-]/, '')
    .split('.');
  const digits = integerPart + fractionPart;
  const point = integerPart.length + exponent;

  let plain: string;
  if (point <= 0) {
    plain = `0.${'0'.repeat(-point)}${digits}`;
  } else if (point >= digits.length) {
    plain = `${digits}${'0'.repeat(point - digits.length)}`;
  } else {
    plain = `${digits.slice(0, point)}.${digits.slice(point)}`;
  }

  return `${negative ? '-' : ''}${plain}`;
}

function parse(value: number | string): ScaledDecimal {
  const text = toPlainString(value);
  const match = DECIMAL_PATTERN.exec(text);
  if (!match) {
    throw new Error(`Invalid decimal value: ${text}`);
  }

  const [, sign, integerPart, fractionPart = ''] = match;
  const units = BigInt(`${integerPart}${fractionPart}`);
  return { units: sign === '-' ? -units : units, scale: fractionPart.length };
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

/** Rescales rounding half away from zero. */
function rescale(units: bigint, from: number, to: number): bigint {
  if (from === to) return units;
  if (to > from) return units * pow10(to - from);

  const divisor = pow10(from - to);
  const negative = units < 0n;
  const absolute = negative ? -units : units;

  let quotient = absolute / divisor;
  if ((absolute % divisor) * 2n >= divisor) quotient += 1n;
  return negative ? -quotient : quotient;
}

function formatUnits(units: bigint, scale: number): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const padded = absolute.toString().padStart(scale + 1, '0');
  const split = padded.length - scale;
  const integerPart = padded.slice(0, split);
  const fractionPart = scale > 0 ? `.${padded.slice(split)}` : '';

  return `${negative ? '-' : ''}${integerPart}${fractionPart}`;
}

function divideRounded(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n !== denominator < 0n;
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;

  let quotient = absoluteNumerator / absoluteDenominator;
  if ((absoluteNumerator % absoluteDenominator) * 2n >= absoluteDenominator) {
    quotient += 1n;
  }
  return negative ? -quotient : quotient;
}

/** Formats a provider value at the given scale (half away from zero). */
export function normalizeDecimal(
  value: number | string,
  scale: number,
): string {
  const parsed = parse(value);
  return formatUnits(rescale(parsed.units, parsed.scale, scale), scale);
}

export function addDecimals(
  left: number | string,
  right: number | string,
  scale: number,
): string {
  const a = parse(left);
  const b = parse(right);
  const commonScale = Math.max(a.scale, b.scale);
  const sum =
    rescale(a.units, a.scale, commonScale) +
    rescale(b.units, b.scale, commonScale);

  return formatUnits(rescale(sum, commonScale, scale), scale);
}

export function divideDecimals(
  dividend: number | string,
  divisor: number | string,
  scale: number,
): string {
  const a = parse(dividend);
  const b = parse(divisor);
  if (b.units === 0n) {
    throw new Error('Decimal division by zero');
  }

  const exponent = b.scale + scale - a.scale;
  let numerator = a.units;
  let denominator = b.units;
  if (exponent >= 0) {
    numerator *= pow10(exponent);
  } else {
    denominator *= pow10(-exponent);
  }

  return formatUnits(divideRounded(numerator, denominator), scale);
}

/** Equality after rounding both values to the same scale. */
export function equalDecimals(
  left: number | string,
  right: number | string,
  scale: number,
): boolean {
  return normalizeDecimal(left, scale) === normalizeDecimal(right, scale);
}

/**
 * Compares two decimals without rounding: returns `-1` when `left < right`,
 * `1` when `left > right` and `0` when they are equal at the common scale.
 * Used for balance checks where rounding down could authorise an unaffordable
 * transfer.
 */
export function compareDecimals(
  left: number | string,
  right: number | string,
): number {
  const a = parse(left);
  const b = parse(right);
  const commonScale = Math.max(a.scale, b.scale);
  const leftUnits = rescale(a.units, a.scale, commonScale);
  const rightUnits = rescale(b.units, b.scale, commonScale);

  if (leftUnits < rightUnits) return -1;
  if (leftUnits > rightUnits) return 1;
  return 0;
}

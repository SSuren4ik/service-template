const REDACTED = '[REDACTED]';
const TRUNCATED = '[TRUNCATED]';
const CIRCULAR = '[CIRCULAR]';

const MAX_DEPTH = 6;

const SENSITIVE_FRAGMENTS = [
  'password',
  'secret',
  'token',
  'authorization',
  'signature',
  'apikey',
  'cookie',
  'credential',
  'paymentdata',
  'qrpayload',
  'qrhash',
  'customerid',
  'kyc',
  'passport',
  'documentnumber',
  'cardnumber',
];

const SENSITIVE_EXACT = new Set([
  'qr',
  'phone',
  'email',
  'address',
  'hmac',
  'dob',
  'birthdate',
  'firstname',
  'lastname',
  'fullname',
]);

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    SENSITIVE_EXACT.has(normalized) ||
    SENSITIVE_FRAGMENTS.some((fragment) => normalized.includes(fragment))
  );
}

export function sanitizeLogValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
  depth = 0,
): unknown {
  if (value === null || value === undefined) return value;

  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (typeof value === 'bigint') return value.toString();

  if (value instanceof Date) return value.toISOString();

  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  if (typeof value !== 'object') return String(value);

  if (seen.has(value)) return CIRCULAR;
  if (depth >= MAX_DEPTH) return TRUNCATED;

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogValue(item, seen, depth + 1));
  }

  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    result[key] = isSensitiveKey(key)
      ? REDACTED
      : sanitizeLogValue(nested, seen, depth + 1);
  }

  return result;
}

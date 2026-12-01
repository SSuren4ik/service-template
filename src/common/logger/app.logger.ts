import { Injectable, type LoggerService, type LogLevel } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sanitizeLogValue } from './log-sanitizer';

type LogContext = Record<string, unknown>;

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  verbose: 0,
  debug: 10,
  log: 20,
  warn: 30,
  error: 40,
  fatal: 50,
};

export function parseLogLevel(raw: string | undefined): LogLevel {
  const normalized = (raw ?? 'info').toLowerCase();
  if (normalized === 'info') return 'log';
  if (normalized in LEVEL_WEIGHT) return normalized as LogLevel;
  return 'log';
}

@Injectable()
export class AppLogger implements LoggerService {
  private context?: string;
  private readonly level: LogLevel;

  constructor(config: ConfigService) {
    this.level = parseLogLevel(config.get<string>('app.logLevel'));
  }

  setContext(context: string): void {
    this.context = context;
  }

  private shouldLog(level: LogLevel): boolean {
    return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[this.level];
  }

  private emit(
    level: LogLevel,
    message: unknown,
    ...optionalParams: unknown[]
  ): void {
    if (!this.shouldLog(level)) return;

    let msg = '';
    let context: LogContext = {};

    if (typeof message === 'string') {
      msg = message;
      const maybeContext = optionalParams[0];
      if (
        maybeContext &&
        typeof maybeContext === 'object' &&
        !Array.isArray(maybeContext) &&
        !(maybeContext instanceof Error)
      ) {
        context = maybeContext as LogContext;
      }
    } else if (message && typeof message === 'object') {
      const record = message as LogContext;
      msg = typeof record.msg === 'string' ? record.msg : level;
      context = { ...record };
      delete context.msg;
    } else {
      msg = String(message);
    }

    const payload = {
      ...(sanitizeLogValue(context) as LogContext),
      ts: new Date().toISOString(),
      level: level === 'log' ? 'info' : level,
      msg,
      ...(this.context ? { context: this.context } : {}),
    };

    const line = `${JSON.stringify(payload)}\n`;
    if (level === 'error' || level === 'fatal') {
      process.stderr.write(line);
      return;
    }
    process.stdout.write(line);
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('log', message, ...optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('error', message, ...optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('warn', message, ...optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('debug', message, ...optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('verbose', message, ...optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.emit('fatal', message, ...optionalParams);
  }
}

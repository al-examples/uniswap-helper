import { getAsyncStorage } from './async-storage';

type LogLevel = 'info' | 'debug' | 'warning' | 'error' | 'notice' | 'reset';

interface ILogger {
  default: Record<string, unknown>;
  silly: () => void;
  debug: (...params: unknown[]) => void;
  notice: (...params: unknown[]) => void;
  info: (...params: unknown[]) => void;
  warning: (...params: unknown[]) => void;
  error: (...params: unknown[]) => void;
  create: (logArgs: Record<string, unknown>) => ILogger;
}

const COLORS: Record<LogLevel, string> = {
  info: '\x1b[36m', // cyan
  debug: '\x1b[32m', // green
  warning: '\x1b[33m', // yellow
  error: '\x1b[31m', // red
  notice: '\x1b[35m', // magenta
  reset: '\x1b[0m',
};

const log = (level: LogLevel, data: unknown[]) => {
  const color: string = COLORS[level] || COLORS.info;

  const storage = getAsyncStorage();
  const rid = storage?.requestId;
  const ctxPrefix = rid ? `rid=${rid} | ` : '';

  const message =
    `${color}${new Date().toISOString().split('.')[0]} [${level}] ` +
    ctxPrefix +
    data.map((item: unknown) => JSON.stringify(item)).join(' | ') +
    COLORS.reset +
    '\n';
  if (level === 'error') {
    process.stderr.write(message);
  } else {
    process.stdout.write(message);
  }
};

export const Logger: ILogger = {
  default: {},
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  silly: (): void => {},
  debug: (...params: unknown[]): void => {
    log('debug', params);
  },
  notice: (...params: unknown[]): void => {
    log('notice', params);
  },
  info: (...params: unknown[]): void => {
    log('info', params);
  },
  warning: (...params: unknown[]): void => {
    log('warning', params);
  },
  error: (...params: unknown[]): void => {
    log('error', params);
  },
  create: (logArgs: Record<string, unknown>): ILogger => {
    return { ...Logger, default: logArgs };
  },
};

export const L = (): ILogger => getAsyncStorage()?.logger ?? Logger;

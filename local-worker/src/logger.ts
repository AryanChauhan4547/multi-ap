import { getConfig } from './config.js';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  workerId: string;
  metadata?: Record<string, unknown>;
}

const levelPriority: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function shouldLog(level: LogLevel): boolean {
  const config = getConfig();
  return levelPriority[level] >= levelPriority[config.logging.level];
}

function formatEntry(level: LogLevel, message: string, metadata?: Record<string, unknown>): LogEntry {
  const config = getConfig();
  return {
    timestamp: new Date().toISOString(),
    level,
    message,
    workerId: config.worker.id,
    metadata,
  };
}

function writeLog(entry: LogEntry): void {
  const config = getConfig();
  if (config.logging.format === 'json') {
    console.log(JSON.stringify(entry));
  } else {
    const meta = entry.metadata ? ` ${JSON.stringify(entry.metadata)}` : '';
    console.log(`[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.workerId}] ${entry.message}${meta}`);
  }
}

export const logger = {
  debug(message: string, metadata?: Record<string, unknown>): void {
    if (shouldLog('debug')) writeLog(formatEntry('debug', message, metadata));
  },
  info(message: string, metadata?: Record<string, unknown>): void {
    if (shouldLog('info')) writeLog(formatEntry('info', message, metadata));
  },
  warn(message: string, metadata?: Record<string, unknown>): void {
    if (shouldLog('warn')) writeLog(formatEntry('warn', message, metadata));
  },
  error(message: string, metadata?: Record<string, unknown>): void {
    if (shouldLog('error')) writeLog(formatEntry('error', message, metadata));
  },
};
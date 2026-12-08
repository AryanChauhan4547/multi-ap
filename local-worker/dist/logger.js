import { getConfig } from './config.js';
const levelPriority = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
};
function shouldLog(level) {
    const config = getConfig();
    return levelPriority[level] >= levelPriority[config.logging.level];
}
function formatEntry(level, message, metadata) {
    const config = getConfig();
    return {
        timestamp: new Date().toISOString(),
        level,
        message,
        workerId: config.worker.id,
        metadata,
    };
}
function writeLog(entry) {
    const config = getConfig();
    if (config.logging.format === 'json') {
        console.log(JSON.stringify(entry));
    }
    else {
        const meta = entry.metadata ? ` ${JSON.stringify(entry.metadata)}` : '';
        console.log(`[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.workerId}] ${entry.message}${meta}`);
    }
}
export const logger = {
    debug(message, metadata) {
        if (shouldLog('debug'))
            writeLog(formatEntry('debug', message, metadata));
    },
    info(message, metadata) {
        if (shouldLog('info'))
            writeLog(formatEntry('info', message, metadata));
    },
    warn(message, metadata) {
        if (shouldLog('warn'))
            writeLog(formatEntry('warn', message, metadata));
    },
    error(message, metadata) {
        if (shouldLog('error'))
            writeLog(formatEntry('error', message, metadata));
    },
};
//# sourceMappingURL=logger.js.map
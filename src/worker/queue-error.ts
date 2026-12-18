import { log, type LogFields } from '../lib/server/shared/logger';

type ErrorEmitter = {
	on(event: 'error', handler: (error: unknown) => void): void;
};

type ErrorLog = (level: 'error', message: string, fields?: LogFields) => void;

/** pg-boss emits connection failures. Without a listener, Node treats that as fatal. */
export function logQueueErrors(emitter: ErrorEmitter, write: ErrorLog = log): void {
	emitter.on('error', (error: unknown) => {
		write('error', 'queue connection error', {
			err: error instanceof Error ? error.message : 'unknown'
		});
	});
}

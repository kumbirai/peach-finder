import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { logQueueErrors } from './queue-error';

describe('logQueueErrors', () => {
	it('records a queue connection error instead of leaving it unhandled', () => {
		const emitter = new EventEmitter();
		const lines: Array<{ message: string; err: string }> = [];
		logQueueErrors(emitter, (_level, message, fields) => {
			lines.push({ message, err: String(fields?.err) });
		});

		expect(() => emitter.emit('error', new Error('terminating connection'))).not.toThrow();
		expect(lines).toEqual([{ message: 'queue connection error', err: 'terminating connection' }]);
	});
});

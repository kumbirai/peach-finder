import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessagingTransport } from './ws-transport';

class MockSocket extends EventTarget {
	static sockets: MockSocket[] = [];
	static OPEN = 1;
	readyState = 0;
	url: string;

	constructor(url: string) {
		super();
		this.url = url;
		MockSocket.sockets.push(this);
	}

	send(): void {}

	close(): void {
		this.readyState = 3;
		this.dispatchEvent(new Event('close'));
	}

	open(): void {
		this.readyState = MockSocket.OPEN;
		this.dispatchEvent(new Event('open'));
	}
}

describe('MessagingTransport catch-up', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		MockSocket.sockets = [];
	});

	it('stays offline until catch-up resolves, then announces live', async () => {
		vi.stubGlobal('WebSocket', MockSocket);
		vi.stubGlobal('window', { location: { protocol: 'http:', host: 'localhost' } });
		const phases: string[] = [];
		let release: (cursor: string) => void = () => {};
		const caught = new Promise<string>((resolve) => {
			release = resolve;
		});
		const transport = new MessagingTransport({
			onServerMessage: () => {},
			onPollMessages: () => {},
			onConnectionPhaseChange: (phase) => phases.push(phase),
			onCatchUp: () => caught
		});

		transport.start('thread-1', null);
		expect(phases).toEqual(['connecting']);
		MockSocket.sockets.at(-1)?.open();
		await Promise.resolve();
		expect(phases).not.toContain('live');

		release('message-9');
		await vi.waitFor(() => expect(phases.at(-1)).toBe('live'));
		transport.stop();
	});

	it('announces reconnecting as soon as the socket closes', async () => {
		vi.stubGlobal('WebSocket', MockSocket);
		vi.stubGlobal('window', { location: { protocol: 'http:', host: 'localhost' } });
		const phases: string[] = [];
		const transport = new MessagingTransport({
			onServerMessage: () => {},
			onPollMessages: () => {},
			onConnectionPhaseChange: (phase) => phases.push(phase),
			onCatchUp: async () => 'message-1'
		});

		transport.start('thread-1', null);
		const socket = MockSocket.sockets.at(-1);
		socket?.open();
		await vi.waitFor(() => expect(phases.at(-1)).toBe('live'));
		socket?.close();
		expect(phases.at(-1)).toBe('reconnecting');
		transport.stop();
	});

	it('does not announce live when catch-up fails', async () => {
		vi.stubGlobal('WebSocket', MockSocket);
		vi.stubGlobal('window', { location: { protocol: 'http:', host: 'localhost' } });
		const phases: string[] = [];
		const transport = new MessagingTransport({
			onServerMessage: () => {},
			onPollMessages: () => {},
			onConnectionPhaseChange: (phase) => phases.push(phase),
			onCatchUp: async () => {
				throw new Error('catch-up failed');
			}
		});

		transport.start('thread-1', null);
		MockSocket.sockets.at(-1)?.open();
		await vi.waitFor(() => expect(phases).toContain('reconnecting'));
		expect(phases).not.toContain('live');
		transport.stop();
	});
});

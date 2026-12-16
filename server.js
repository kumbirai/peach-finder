import { createServer } from 'node:http';
import { assertProductionConfig } from './src/lib/server/production-config.ts';
import { attachWsUpgrade } from './src/lib/server/ws/attach.ts';

assertProductionConfig();

// Allow the 10 MiB media payload plus its multipart envelope.
process.env.BODY_SIZE_LIMIT ??= '11M';
const { handler } = await import('./build/handler.js');

const port = Number(process.env.PORT ?? 3000);
const server = createServer((req, res) => {
	void handler(req, res);
});

server.on('upgrade', (req, socket, head) => {
	void attachWsUpgrade(req, socket, head);
});

server.listen(port, () => {
	console.info(`peach-finder listening on ${port}`);
});

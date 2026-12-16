import { closeDb, getDb } from '../src/lib/server/db';
import { runSearchProjectionReconcile } from '../src/lib/server/modules/discovery-search';

try {
	const result = await runSearchProjectionReconcile(getDb(), new Date());
	console.log(
		`search-projection-reconcile complete (upserted=${result.upserted}, removed=${result.removed})`
	);
} finally {
	await closeDb();
}

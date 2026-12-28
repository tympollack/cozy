import fs from 'node:fs';
import path from 'node:path';
import { COZY_MOCK_SNAPSHOT, validateMockFixtures } from '../lib/mock/cozyFixtures.ts';

function main() {
  const validation = validateMockFixtures(COZY_MOCK_SNAPSHOT);
  if (!validation.valid) {
    console.error('Mock fixture validation failed:');
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const outputPath = path.resolve(process.cwd(), '.cozy-mock-state.json');
  fs.writeFileSync(outputPath, `${JSON.stringify(COZY_MOCK_SNAPSHOT, null, 2)}\n`, 'utf-8');

  console.log(
    `[cozy:seed:mock] Wrote ${COZY_MOCK_SNAPSHOT.users.length} users, ` +
      `${COZY_MOCK_SNAPSHOT.groups.length} groups, ${COZY_MOCK_SNAPSHOT.posts.length} posts, ` +
      `${COZY_MOCK_SNAPSHOT.transactions.length} transactions to .cozy-mock-state.json`
  );
}

main();

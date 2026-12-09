// Wipes the dev database, reapplies every migration and seeds it again.
import { execSync } from 'child_process';
import path from 'path';
import { assertDevDatabase, assertSeedData, run } from './common';

run(() => {
  assertDevDatabase();
  assertSeedData(); // check before wiping anything
  const options = { stdio: 'inherit' as const, cwd: path.resolve(__dirname, '../..') };
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', options);
  execSync('npm run db:seed', options);
});

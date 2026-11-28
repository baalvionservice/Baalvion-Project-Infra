// Applies the auth-service migrations. With DATABASE_URL set it uses your own psql;
// otherwise it uses the psql inside the local Postgres container from `pnpm run infra:up`.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const service = path.join(root, 'Backend/services/identity/auth-service');

// The service's own `migrate` script is the one list of files and their order.
const { scripts } = JSON.parse(readFileSync(path.join(service, 'package.json'), 'utf8'));
const files = scripts.migrate.match(/migrations\/\S+\.sql/g);

const databaseUrl = process.env.DATABASE_URL;
const [command, args] = databaseUrl
  ? ['psql', [databaseUrl]]
  : ['docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c', 'exec psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"']];

for (const file of files) {
  console.log(`applying ${file}`);
  const result = spawnSync(command, databaseUrl ? [...args, '-q', '-v', 'ON_ERROR_STOP=1'] : args, {
    cwd: root,
    input: readFileSync(path.join(service, file)),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (result.status !== 0) {
    console.error(
      result.error
        ? `Could not run ${command}: ${result.error.message}`
        : `${file} failed. Is the database running? Start it with: pnpm run infra:up`,
    );
    process.exit(1);
  }
}
console.log(`${files.length} auth migrations applied`);

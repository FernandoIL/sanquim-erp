// Copia as migrações SQL para dentro do código da função (server/migrations.generated.mjs).
// Usado quando o banco NÃO é o Netlify Database (ex.: Neon/Supabase via DATABASE_URL,
// ou o modo local com PGlite): nesses casos a própria API aplica as migrações.
// Roda automaticamente no build do Netlify (npm run build).
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'database/migrations');
const items = readdirSync(dir).sort().map((name) => {
  const full = path.join(dir, name);
  if (statSync(full).isDirectory()) {
    const f = path.join(full, 'migration.sql');
    return existsSync(f) ? { name, sql: readFileSync(f, 'utf8') } : null;
  }
  return name.endsWith('.sql') ? { name: name.replace(/\.sql$/, ''), sql: readFileSync(full, 'utf8') } : null;
}).filter(Boolean);

const body = `// ARQUIVO GERADO por scripts/embed-migrations.mjs — não edite à mão.\nexport const MIGRATIONS = ${JSON.stringify(items, null, 0)};\n`;
writeFileSync(path.join(root, 'server/migrations.generated.mjs'), body);
console.log(`Migrações embutidas: ${items.map((i) => i.name).join(', ')}`);

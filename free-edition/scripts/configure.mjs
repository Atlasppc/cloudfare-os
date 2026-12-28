import fs from 'node:fs';
const args = process.argv.slice(2);
// pnpm 11 forwards the optional argument separator to scripts.
if (args[0] === '--') args.shift();
const [id, name = 'orbit-workspace-free', dbName = 'orbit-workspace-free'] = args;
if (args.length > 3 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id ?? '') ||
    !/^[a-z][a-z0-9-]{2,62}$/.test(name) || !/^[a-z][a-z0-9_-]{2,62}$/.test(dbName)) {
  console.error('Usage: pnpm run config -- YOUR_D1_UUID [worker-name] [database-name]');
  process.exit(1);
}
const file = new URL('../wrangler.json', import.meta.url);
if (fs.existsSync(file)) {
  console.error('wrangler.json already exists. Edit it explicitly; not overwritten.');
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(new URL('../wrangler.example.json', import.meta.url), 'utf8'));
config.name = name;
config.d1_databases[0].database_id = id;
config.d1_databases[0].database_name = dbName;
fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
console.log('Created wrangler.json; review plan, account and bindings before deploying.');

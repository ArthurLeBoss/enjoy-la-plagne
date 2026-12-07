// Export de secours des contenus publics (zones, FAQ, réglages, questions, réponses), sans données de compte.
// Usage : SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup.mjs [dossier]
// La clé service ne doit jamais être commitée ni posée côté client.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Il faut SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans l’environnement.');
  process.exit(1);
}
const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/backup_export`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: '{}'
});
if (!res.ok) {
  console.error(`Échec de l'export : ${res.status} ${await res.text()}`);
  process.exit(1);
}
const data = await res.json();
const dir = process.argv[2] ?? 'backups';
mkdirSync(dir, { recursive: true });
const file = join(dir, `enjoy-${new Date().toISOString().slice(0, 10)}.json`);
writeFileSync(file, JSON.stringify(data, null, 2));
console.log(`Export écrit : ${file} (${data.questions?.length ?? 0} questions, ${data.faq?.length ?? 0} entrées de FAQ)`);

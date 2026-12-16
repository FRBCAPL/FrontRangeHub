/**
 * Writes one public page per shop item so Facebook can show the cue name,
 * description, and photo on frontrangepool.com.
 * Safe to run before a build. If the shop list can't be loaded, the old pages stay.
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shareCard, sharePageHtml, shopItemUrl } from '../../supabase/functions/consignment-share/shareCard.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'item-share');
const configPath = path.join(root, 'src', 'config', 'supabase.js');

function configValue(source, name) {
  const match = source.match(new RegExp(`${name} = '([^']+)'`));
  return match ? match[1] : '';
}

async function loadItems() {
  const source = readFileSync(configPath, 'utf8');
  const supabaseUrl = configValue(source, 'supabaseUrl');
  const supabaseAnonKey = configValue(source, 'supabaseAnonKey');
  if (!supabaseUrl || !supabaseAnonKey) throw new Error('Shop connection is missing.');
  const response = await fetch(
    `${supabaseUrl}/rest/v1/consignment_catalog?select=item_number,name,brand,model,condition,description,selling_price,price_tax_included,photo_urls`,
    { headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` } },
  );
  if (!response.ok) throw new Error(`Shop list returned ${response.status}`);
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

async function main() {
  const items = await loadItems();
  await mkdir(outDir, { recursive: true });
  const old = await readdir(outDir);
  await Promise.all(old.filter((name) => name.endsWith('.html')).map((name) => rm(path.join(outDir, name))));
  let written = 0;
  for (const item of items) {
    const number = String(item?.item_number || '');
    if (!/^[A-Za-z0-9-]{1,40}$/.test(number)) continue;
    const card = shareCard(item);
    const pageUrl = `https://frontrangepool.com/item-share/${encodeURIComponent(number)}.html`;
    const html = sharePageHtml({ ...card, pageUrl, shopUrl: shopItemUrl(number) });
    await writeFile(path.join(outDir, `${number}.html`), html);
    written += 1;
  }
  console.log(`Wrote ${written} shop share page(s).`);
}

main().catch((err) => {
  console.warn(`Shop share pages were left as they are: ${err.message}`);
});

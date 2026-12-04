import { readFile } from 'node:fs/promises';
import { connect } from './_env.js';
import { types } from '../shared/schema.js';
import { csvToObjects } from '../shared/csv.js';
import { fromCsvRow, imageIdsOf, newId } from '../shared/content.js';

const [typeKey, file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const type = types[typeKey];
if (!type || !file) {
  console.log(`Usage: node scripts/import-csv.js <${Object.keys(types).join('|')}> <file.csv> [--ready]`);
  process.exit(1);
}
const status = process.argv.includes('--ready') ? 'ready' : 'draft';
const rows = csvToObjects(await readFile(file, 'utf8'));
const { db } = await connect();
const now = Date.now();
const stamp = { updatedAt: now, updatedBy: 'import', updatedByName: 'CSV import' };

const writes = rows.map((row, i) => {
  const data = fromCsvRow(type, row);
  const id = String(row.id || '').trim();
  if (id) return { op: 'update', path: `${typeKey}/${id}`, data: { ...data, imageIds: imageIdsOf(type, data), ...stamp } };
  return { op: 'create', path: `${typeKey}/${newId()}`, data: { status, order: i, createdAt: now, ...data, imageIds: imageIdsOf(type, data), ...stamp } };
});
await db.commit(writes);
console.log(`Imported ${writes.length} ${writes.length === 1 ? type.one : type.label.toLowerCase()} (${writes.filter((w) => w.op === 'update').length} updated). Open the admin to check them.`);

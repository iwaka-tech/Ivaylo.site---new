// Copies articles, comments and votes from the old Turso database into migration.sql, ready for D1.
// Usage: node --env-file=.env scripts/export-turso.mjs
// It only reads from Turso. The admin password and sessions are left out on purpose.
import { writeFileSync } from 'node:fs';
import { createClient } from '@libsql/client';

const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  console.error('Липсва TURSO_DATABASE_URL в .env');
  process.exit(1);
}
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

const TABLES = {
  articles: ['id', 'title', 'content', 'category', 'tag', 'media_url', 'media_type', 'likes', 'dislikes', 'created_at'],
  comments: ['id', 'article_id', 'parent_id', 'name', 'instagram', 'content', 'likes', 'dislikes', 'author_token', 'is_admin', 'created_at'],
  votes: ['target_id', 'voter', 'type'],
};
const literal = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

const lines = [];
let articleIds;
for (const [table, columns] of Object.entries(TABLES)) {
  const exists = await db.execute({ sql: "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", args: [table] });
  let rows = exists.rows.length ? (await db.execute(`SELECT ${columns.join(', ')} FROM ${table}`)).rows : [];
  if (table === 'articles') articleIds = new Set(rows.map((r) => r.id));
  if (table === 'comments') {
    // D1 enforces the link to an article, so comments of deleted articles can't be copied
    const orphans = rows.filter((r) => !articleIds.has(r.article_id)).length;
    if (orphans) console.warn(`Пропуснати коментари към изтрити статии: ${orphans}`);
    rows = rows.filter((r) => articleIds.has(r.article_id));
  }
  for (const row of rows) {
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((c) => literal(row[c])).join(', ')});`;
    if (Buffer.byteLength(sql) > 100_000) {
      console.error(`${table} ${row.id}: редът е над 100 KB, а D1 не приема толкова дълга заявка.`);
      process.exitCode = 1;
    }
    lines.push(sql);
  }
  console.log(`${table}: ${rows.length}`);
}
writeFileSync('migration.sql', lines.join('\n') + '\n');
console.log('Готово: migration.sql');

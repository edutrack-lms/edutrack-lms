// Verify the private read-only view still has the inventory recorded by the API runner.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')

async function main() {
  const [checkout, accessFile] = process.argv.slice(2)
  const cfg = JSON.parse(fs.readFileSync(accessFile))
  assert.match(cfg.schema, /^s7_quan_official_[a-f0-9]{16}$/)
  const { Pool } = require(path.join(checkout, 'backend/node_modules/pg'))
  const db = new Pool({ connectionString: cfg.databaseUrl,
    options: '-c search_path=' + cfg.schema + ' -c default_transaction_read_only=on -c timezone=UTC' })
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    for (const item of cfg.inventory) {
      assert.match(item.table, /^[a-z][a-z0-9_]*$/)
      const { rows: [row] } = await db.query(`SELECT count(*)::int AS count,
        COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text AS data
        FROM "${cfg.schema}"."${item.table}" t`)
      assert.equal(row.count, item.count)
      assert.equal(createHash('sha256').update(row.data).digest('hex'), item.sha256)
    }
    console.log('UNCHANGED')
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
}
main().catch(() => { console.error('VIEW_INVENTORY_MISMATCH'); process.exitCode = 1 })

const { pool } = require('../config/db');

async function main() {
  try {
    const { rows } = await pool.query('SELECT current_database() AS database, version() AS version');
    console.log(JSON.stringify({ status: 'OK', database: rows[0].database, version: rows[0].version }));
  } catch {
    console.error('Database connection failed. Check the private backend/.env and network access.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();

const { Pool } = require('pg');
require('dotenv').config();

// Pool dùng chung cho toàn bộ backend — services (Tú) và routes (Quân)
// đều nên import từ đây, thay vì mỗi nơi tự tạo Pool riêng.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

module.exports = { pool };

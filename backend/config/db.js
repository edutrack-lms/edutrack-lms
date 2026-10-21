require('./load-env');
const { createDatabasePool } = require('./create-pool');

// Pool dùng chung cho toàn bộ backend — services (Tú) và routes (Quân)
// đều nên import từ đây, thay vì mỗi nơi tự tạo Pool riêng.
const pool = createDatabasePool();

module.exports = { pool };

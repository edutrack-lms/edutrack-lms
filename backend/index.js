const express = require('express');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// Khởi tạo kết nối database từ biến môi trường
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Endpoint kiểm tra sức khỏe hệ thống và kết nối DB
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: "OK", message: "Database connected" });
  } catch (error) {
    res.status(500).json({ status: "ERROR", error: error.message });
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
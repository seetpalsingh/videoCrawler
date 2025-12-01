#!/usr/bin/env node

/**
 * Check if poster columns exist in discovered_videos table
 */

require('dotenv').config({ override: true });
const mysql = require('mysql2');

const connection = mysql.createConnection({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

connection.connect((err) => {
  if (err) {
    console.error('❌ Connection failed:', err.message);
    process.exit(1);
  }

  console.log('✓ Connected to MySQL\n');

  const sql = 'DESCRIBE discovered_videos';

  connection.query(sql, (err, results) => {
    if (err) {
      console.error('❌ Query failed:', err.message);
      connection.end();
      process.exit(1);
    }

    console.log('📋 Columns in discovered_videos table:');
    console.log('='.repeat(80));

    const posterColumns = ['tmdb_id', 'local_poster_path', 'poster_status', 'poster_downloaded_at'];
    const existingColumns = results.map(row => row.Field);

    results.forEach(row => {
      const isPosterColumn = posterColumns.includes(row.Field);
      const marker = isPosterColumn ? '🎯' : '  ';
      console.log(`${marker} ${row.Field.padEnd(30)} ${row.Type.padEnd(20)} ${row.Null} ${row.Key} ${row.Default || ''}`);
    });

    console.log('\n' + '='.repeat(80));
    console.log('Poster columns status:');
    posterColumns.forEach(col => {
      if (existingColumns.includes(col)) {
        console.log(`   ✓ ${col} (exists)`);
      } else {
        console.log(`   ✗ ${col} (MISSING)`);
      }
    });

    connection.end();
  });
});

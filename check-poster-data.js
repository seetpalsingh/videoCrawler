#!/usr/bin/env node

require('dotenv').config();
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

  // Check poster status distribution
  const statusSql = `
    SELECT
      poster_status,
      COUNT(*) as count
    FROM discovered_videos
    GROUP BY poster_status
  `;

  connection.query(statusSql, (err, results) => {
    if (err) {
      console.error('❌ Query failed:', err.message);
      connection.end();
      process.exit(1);
    }

    console.log('📊 Poster Status Distribution:');
    console.log('='.repeat(80));
    results.forEach(row => {
      console.log(`   ${(row.poster_status || 'NULL').padEnd(20)} : ${row.count}`);
    });

    console.log('\n📋 Sample videos without posters:');
    console.log('='.repeat(80));

    // Query used by getVideosWithoutPosters
    const sampleSql = `
      SELECT id, title, raw_name, year, file_url,
             local_poster_path, poster_status
      FROM discovered_videos
      WHERE (local_poster_path IS NULL OR local_poster_path = '')
        AND poster_status NOT IN ('failed', 'unavailable')
      ORDER BY discovered_at DESC
      LIMIT 5
    `;

    connection.query(sampleSql, (err, videos) => {
      if (err) {
        console.error('❌ Query failed:', err.message);
      } else {
        console.log(`Found ${videos.length} videos\n`);
        videos.forEach(v => {
          console.log(`ID: ${v.id}`);
          console.log(`  Title: ${v.title || 'NULL'}`);
          console.log(`  Raw: ${v.raw_name || 'NULL'}`);
          console.log(`  Year: ${v.year || 'NULL'}`);
          console.log(`  Poster Path: ${v.local_poster_path || 'NULL'}`);
          console.log(`  Poster Status: ${v.poster_status || 'NULL'}`);
          console.log();
        });
      }

      connection.end();
    });
  });
});

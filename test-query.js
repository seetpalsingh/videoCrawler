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

console.log('Testing SQL query directly on database...');
console.log('='.repeat(80));
console.log();

connection.connect((err) => {
  if (err) {
    console.error('❌ Connection failed:', err.message);
    process.exit(1);
  }

  console.log(`✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
  console.log();

  // First, check total videos in table
  const countSql = 'SELECT COUNT(*) as total FROM discovered_videos';

  connection.query(countSql, (err, results) => {
    if (err) {
      console.error('❌ Count query failed:', err.message);
      connection.end();
      process.exit(1);
    }

    console.log('📊 Total videos in discovered_videos:', results[0].total);
    console.log();

    if (results[0].total === 0) {
      console.log('❌ Database is empty! No videos have been crawled yet.');
      console.log();
      console.log('To add videos:');
      console.log('1. Start server: npm start');
      console.log('2. Run a crawl via API or web interface');
      connection.end();
      return;
    }

    // Now run the poster query
    const posterSql = `
      SELECT id, title, raw_name, year, file_url, poster_status, local_poster_path
      FROM discovered_videos
      WHERE (local_poster_path IS NULL OR local_poster_path = '')
        AND poster_status NOT IN ('failed', 'unavailable')
      ORDER BY discovered_at DESC
      LIMIT 50
    `;

    console.log('Running poster query:');
    console.log(posterSql);
    console.log();

    connection.query(posterSql, (err, videos) => {
      if (err) {
        console.error('❌ Query failed:', err.message);
        connection.end();
        process.exit(1);
      }

      console.log('📋 Query Results:');
      console.log('-'.repeat(80));
      console.log(`Found ${videos.length} videos needing posters`);
      console.log();

      if (videos.length === 0) {
        console.log('✅ All videos already have posters or are marked as failed/unavailable');

        // Check what statuses exist
        const statusSql = 'SELECT poster_status, COUNT(*) as count FROM discovered_videos GROUP BY poster_status';
        connection.query(statusSql, (err, statuses) => {
          console.log();
          console.log('Poster status breakdown:');
          statuses.forEach(s => {
            console.log(`  ${s.poster_status || 'NULL'}: ${s.count}`);
          });
          connection.end();
        });
      } else {
        console.log('Sample results:');
        videos.slice(0, 5).forEach((v, i) => {
          console.log(`${i+1}. ID: ${v.id}`);
          console.log(`   Title: ${v.title || v.raw_name}`);
          console.log(`   Year: ${v.year || 'N/A'}`);
          console.log(`   Poster status: ${v.poster_status || 'NULL'}`);
          console.log(`   Local path: ${v.local_poster_path || 'NULL'}`);
          console.log();
        });
        connection.end();
      }
    });
  });
});

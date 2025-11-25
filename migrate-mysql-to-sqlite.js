const mysql = require('mysql2/promise');
const Database = require('better-sqlite3');

async function migrateMySQLToSQLite() {
  let mysqlConnection;

  try {
    // Connect to MySQL
    console.log('Connecting to MySQL...');
    mysqlConnection = await mysql.createConnection({
      host: 'sql10.freesqldatabase.com',
      port: 3306,
      user: 'sql10809182',
      password: '4YBubbmF9A',
      database: 'sql10809182'
    });

    // Open SQLite database
    console.log('Opening SQLite database...');
    const sqlite = new Database('./data/videos.db');

    // Fetch all videos from MySQL
    console.log('Fetching videos from MySQL...');
    const [videos] = await mysqlConnection.execute(`
      SELECT
        source_url, file_url, domain, title, raw_name, year,
        file_format, content_length, size_formatted,
        duration_seconds, duration_human, probe_method,
        bytes_downloaded, meets_criteria
      FROM discovered_videos
    `);

    console.log(`Found ${videos.length} videos in MySQL`);

    // Prepare SQLite insert statement
    const crypto = require('crypto');
    const insertStmt = sqlite.prepare(`
      INSERT OR REPLACE INTO discovered_videos
      (source_url, source_url_hash, file_url, file_url_hash, domain, title, raw_name, path,
       year, file_format, content_length, size_formatted, duration_seconds, duration_human,
       probe_method, bytes_downloaded, meets_criteria)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Insert videos into SQLite
    console.log('Migrating videos to SQLite...');
    let migrated = 0;

    for (const video of videos) {
      try {
        // Generate hashes
        const fileUrlHash = crypto.createHash('sha256').update(video.file_url).digest('hex');
        const sourceUrlHash = video.source_url
          ? crypto.createHash('sha256').update(video.source_url).digest('hex')
          : null;

        // Extract path from URL
        let path = '';
        try {
          const url = new URL(video.file_url);
          path = url.pathname.substring(0, url.pathname.lastIndexOf('/') + 1);
        } catch (e) {
          // Invalid URL, skip path
        }

        insertStmt.run(
          video.source_url || '',
          sourceUrlHash,
          video.file_url,
          fileUrlHash,
          video.domain,
          video.title || '',
          video.raw_name || '',
          path,
          video.year,
          video.file_format || '',
          video.content_length,
          video.size_formatted || '',
          video.duration_seconds,
          video.duration_human,
          video.probe_method,
          video.bytes_downloaded || 0,
          video.meets_criteria
        );

        migrated++;

        if (migrated % 10 === 0) {
          console.log(`Migrated ${migrated}/${videos.length} videos...`);
        }
      } catch (error) {
        console.error(`Error migrating video ${video.raw_name}:`, error.message);
      }
    }

    console.log(`\n✅ Migration complete! Migrated ${migrated}/${videos.length} videos`);

    // Show SQLite stats
    const count = sqlite.prepare('SELECT COUNT(*) as count FROM discovered_videos').get();
    console.log(`SQLite database now has ${count.count} videos`);

    sqlite.close();
    await mysqlConnection.end();

  } catch (error) {
    console.error('Migration failed:', error.message);
    if (mysqlConnection) await mysqlConnection.end();
    process.exit(1);
  }
}

migrateMySQLToSQLite();

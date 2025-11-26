#!/usr/bin/env node

const mysql = require('mysql2/promise');
const Database = require('better-sqlite3');
require('dotenv').config();

/**
 * Migrate data from SQLite to MySQL
 *
 * Usage:
 *   node migrate-sqlite-to-mysql.js
 *
 * Environment variables required:
 *   DB_HOST - MySQL host
 *   DB_PORT - MySQL port (default: 3306)
 *   DB_USER - MySQL username
 *   DB_PASSWORD - MySQL password
 *   DB_NAME - MySQL database name
 */

async function migrateSQLiteToMySQL() {
  let mysqlConnection;
  let sqlite;

  try {
    // Verify environment variables
    const requiredEnvVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
    const missing = requiredEnvVars.filter(v => !process.env[v]);

    if (missing.length > 0) {
      console.error('❌ Missing required environment variables:', missing.join(', '));
      console.error('\nPlease set these in your .env file or export them:');
      console.error('  DB_HOST=your_mysql_host');
      console.error('  DB_USER=your_mysql_user');
      console.error('  DB_PASSWORD=your_mysql_password');
      console.error('  DB_NAME=your_mysql_database');
      process.exit(1);
    }

    // Open SQLite database
    console.log('📂 Opening SQLite database...');
    const sqlitePath = process.env.SQLITE_PATH || './data/videos.db';
    sqlite = new Database(sqlitePath);
    console.log(`   ✓ Connected to: ${sqlitePath}`);

    // Connect to MySQL
    console.log('\n🔗 Connecting to MySQL...');
    mysqlConnection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      multipleStatements: true
    });
    console.log(`   ✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);

    // Create MySQL schema if it doesn't exist
    console.log('\n🏗️  Creating MySQL schema...');
    await createMySQLSchema(mysqlConnection);
    console.log('   ✓ Schema ready');

    // Migrate discovered_videos
    console.log('\n📹 Migrating discovered_videos...');
    const videosCount = await migrateDiscoveredVideos(sqlite, mysqlConnection);
    console.log(`   ✓ Migrated ${videosCount} videos`);

    // Migrate crawl_jobs
    console.log('\n📊 Migrating crawl_jobs...');
    const jobsCount = await migrateCrawlJobs(sqlite, mysqlConnection);
    console.log(`   ✓ Migrated ${jobsCount} crawl jobs`);

    // Migrate video_series (SQLite only, but attempt migration)
    console.log('\n📺 Migrating video_series...');
    const seriesCount = await migrateVideoSeries(sqlite, mysqlConnection);
    if (seriesCount > 0) {
      console.log(`   ✓ Migrated ${seriesCount} series`);

      console.log('\n🎬 Migrating video_episodes...');
      const episodesCount = await migrateVideoEpisodes(sqlite, mysqlConnection);
      console.log(`   ✓ Migrated ${episodesCount} episodes`);
    } else {
      console.log('   ℹ No series found to migrate');
    }

    // Show final statistics
    console.log('\n' + '='.repeat(60));
    console.log('✅ MIGRATION COMPLETE!');
    console.log('='.repeat(60));

    const [mysqlVideos] = await mysqlConnection.execute('SELECT COUNT(*) as count FROM discovered_videos');
    const [mysqlJobs] = await mysqlConnection.execute('SELECT COUNT(*) as count FROM crawl_jobs');

    console.log(`\n📊 MySQL Database Statistics:`);
    console.log(`   Videos: ${mysqlVideos[0].count}`);
    console.log(`   Crawl Jobs: ${mysqlJobs[0].count}`);

    sqlite.close();
    await mysqlConnection.end();

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error(error.stack);

    if (sqlite) sqlite.close();
    if (mysqlConnection) await mysqlConnection.end();
    process.exit(1);
  }
}

/**
 * Create MySQL schema
 */
async function createMySQLSchema(connection) {
  const schema = `
    CREATE TABLE IF NOT EXISTS discovered_videos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      source_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      source_url_hash VARCHAR(64),
      file_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      file_url_hash VARCHAR(64) UNIQUE,
      domain VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      title TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      raw_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      year VARCHAR(10),
      file_format VARCHAR(20),
      content_length BIGINT,
      size_formatted VARCHAR(50),
      duration_seconds DECIMAL(10,2),
      duration_human VARCHAR(50),
      probe_method VARCHAR(50),
      bytes_downloaded INT DEFAULT 0,
      meets_criteria TINYINT(1),
      language_code VARCHAR(10),
      languages TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      has_subtitles TINYINT(1) DEFAULT 0,
      status VARCHAR(20) DEFAULT 'pending',
      discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_domain (domain),
      INDEX idx_status (status),
      INDEX idx_discovered (discovered_at),
      INDEX idx_source_url_hash (source_url_hash),
      INDEX idx_language (language_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

    CREATE TABLE IF NOT EXISTS crawl_jobs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      source_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      job_type VARCHAR(50),
      status VARCHAR(20) DEFAULT 'pending',
      pages_processed INT DEFAULT 0,
      videos_found INT DEFAULT 0,
      started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP NULL,
      INDEX idx_status (status),
      INDEX idx_started (started_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

    CREATE TABLE IF NOT EXISTS crawl_sources (
      id INT AUTO_INCREMENT PRIMARY KEY,
      url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      url_hash VARCHAR(64) UNIQUE,
      domain VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      enabled TINYINT(1) DEFAULT 1,
      priority INT DEFAULT 0,
      depth_limit INT DEFAULT 5,
      added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_crawled_at TIMESTAMP NULL,
      INDEX idx_domain (domain),
      INDEX idx_enabled (enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

    CREATE TABLE IF NOT EXISTS ftp_servers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      host VARCHAR(191) NOT NULL UNIQUE,
      port INT DEFAULT 21,
      anonymous_allowed TINYINT(1) DEFAULT 0,
      last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      videos_count INT DEFAULT 0,
      status VARCHAR(20) DEFAULT 'active',
      error_message TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      INDEX idx_host (host),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

    CREATE TABLE IF NOT EXISTS video_series (
      id INT AUTO_INCREMENT PRIMARY KEY,
      series_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      series_slug VARCHAR(191) UNIQUE,
      total_episodes INT DEFAULT 0,
      total_seasons INT DEFAULT 0,
      discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_series_slug (series_slug)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;

    CREATE TABLE IF NOT EXISTS video_episodes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      series_id INT NOT NULL,
      video_id INT NOT NULL,
      season_number INT,
      episode_number INT,
      episode_title TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
      detected_pattern VARCHAR(191),
      FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES discovered_videos(id) ON DELETE CASCADE,
      UNIQUE KEY unique_episode (series_id, season_number, episode_number),
      INDEX idx_episodes_series (series_id),
      INDEX idx_episodes_season (season_number),
      INDEX idx_episodes_episode (episode_number)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;
  `;

  const statements = schema.split(';').filter(s => s.trim());
  for (const statement of statements) {
    if (statement.trim()) {
      await connection.execute(statement);
    }
  }
}

/**
 * Migrate discovered_videos table
 */
async function migrateDiscoveredVideos(sqlite, mysql) {
  const videos = sqlite.prepare(`
    SELECT * FROM discovered_videos ORDER BY id ASC
  `).all();

  console.log(`   Found ${videos.length} videos in SQLite`);

  if (videos.length === 0) return 0;

  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const video of videos) {
    try {
      await mysql.execute(`
        INSERT INTO discovered_videos
        (source_url, source_url_hash, file_url, file_url_hash, domain, title, raw_name,
         year, file_format, content_length, size_formatted, duration_seconds, duration_human,
         probe_method, bytes_downloaded, meets_criteria, language_code, languages, has_subtitles,
         status, discovered_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          title = VALUES(title),
          size_formatted = VALUES(size_formatted),
          duration_seconds = VALUES(duration_seconds),
          duration_human = VALUES(duration_human),
          language_code = VALUES(language_code),
          languages = VALUES(languages),
          has_subtitles = VALUES(has_subtitles)
      `, [
        video.source_url || '',
        video.source_url_hash,
        video.file_url,
        video.file_url_hash,
        video.domain,
        video.title || '',
        video.raw_name || '',
        video.year,
        video.file_format || '',
        video.content_length,
        video.size_formatted || '',
        video.duration_seconds,
        video.duration_human,
        video.probe_method,
        video.bytes_downloaded || 0,
        video.meets_criteria,
        video.language_code,
        video.languages,
        video.has_subtitles || 0,
        video.status || 'pending',
        video.discovered_at
      ]);

      migrated++;

      if (migrated % 100 === 0) {
        process.stdout.write(`\r   Progress: ${migrated}/${videos.length} videos...`);
      }
    } catch (error) {
      if (error.message.includes('Duplicate entry')) {
        skipped++;
      } else {
        failed++;
        console.error(`\n   ⚠ Error migrating video ${video.raw_name}:`, error.message);
      }
    }
  }

  if (videos.length > 100) {
    process.stdout.write('\n');
  }

  if (skipped > 0) console.log(`   ℹ Skipped ${skipped} duplicate videos`);
  if (failed > 0) console.log(`   ⚠ Failed to migrate ${failed} videos`);

  return migrated;
}

/**
 * Migrate crawl_jobs table
 */
async function migrateCrawlJobs(sqlite, mysql) {
  // Check if table exists
  const tableExists = sqlite.prepare(`
    SELECT name FROM sqlite_master WHERE type='table' AND name='crawl_jobs'
  `).get();

  if (!tableExists) {
    console.log('   ℹ No crawl_jobs table in SQLite');
    return 0;
  }

  const jobs = sqlite.prepare(`
    SELECT * FROM crawl_jobs ORDER BY id ASC
  `).all();

  console.log(`   Found ${jobs.length} crawl jobs in SQLite`);

  if (jobs.length === 0) return 0;

  let migrated = 0;

  for (const job of jobs) {
    try {
      await mysql.execute(`
        INSERT INTO crawl_jobs
        (source_url, job_type, status, pages_processed, videos_found, started_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        job.source_url,
        job.job_type,
        job.status || 'pending',
        job.pages_processed || 0,
        job.videos_found || 0,
        job.started_at,
        job.completed_at
      ]);

      migrated++;
    } catch (error) {
      console.error(`\n   ⚠ Error migrating crawl job:`, error.message);
    }
  }

  return migrated;
}

/**
 * Migrate video_series table
 */
async function migrateVideoSeries(sqlite, mysql) {
  // Check if table exists
  const tableExists = sqlite.prepare(`
    SELECT name FROM sqlite_master WHERE type='table' AND name='video_series'
  `).get();

  if (!tableExists) {
    console.log('   ℹ No video_series table in SQLite');
    return 0;
  }

  const series = sqlite.prepare(`
    SELECT * FROM video_series ORDER BY id ASC
  `).all();

  console.log(`   Found ${series.length} series in SQLite`);

  if (series.length === 0) return 0;

  let migrated = 0;

  for (const s of series) {
    try {
      await mysql.execute(`
        INSERT INTO video_series
        (series_name, series_slug, total_episodes, total_seasons, discovered_at)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          series_name = VALUES(series_name),
          total_episodes = VALUES(total_episodes),
          total_seasons = VALUES(total_seasons)
      `, [
        s.series_name,
        s.series_slug,
        s.total_episodes || 0,
        s.total_seasons || 0,
        s.discovered_at
      ]);

      migrated++;
    } catch (error) {
      console.error(`\n   ⚠ Error migrating series ${s.series_name}:`, error.message);
    }
  }

  return migrated;
}

/**
 * Migrate video_episodes table
 */
async function migrateVideoEpisodes(sqlite, mysql) {
  // Check if table exists
  const tableExists = sqlite.prepare(`
    SELECT name FROM sqlite_master WHERE type='table' AND name='video_episodes'
  `).get();

  if (!tableExists) {
    console.log('   ℹ No video_episodes table in SQLite');
    return 0;
  }

  const episodes = sqlite.prepare(`
    SELECT * FROM video_episodes ORDER BY id ASC
  `).all();

  console.log(`   Found ${episodes.length} episodes in SQLite`);

  if (episodes.length === 0) return 0;

  let migrated = 0;
  let skipped = 0;

  for (const ep of episodes) {
    try {
      // We need to map the SQLite IDs to MySQL IDs
      // This is a simplified approach - in production you might need more sophisticated ID mapping
      await mysql.execute(`
        INSERT INTO video_episodes
        (series_id, video_id, season_number, episode_number, episode_title, detected_pattern)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          episode_title = VALUES(episode_title),
          detected_pattern = VALUES(detected_pattern)
      `, [
        ep.series_id,
        ep.video_id,
        ep.season_number,
        ep.episode_number,
        ep.episode_title,
        ep.detected_pattern
      ]);

      migrated++;
    } catch (error) {
      if (error.message.includes('Duplicate entry')) {
        skipped++;
      } else {
        console.error(`\n   ⚠ Error migrating episode:`, error.message);
      }
    }
  }

  if (skipped > 0) console.log(`   ℹ Skipped ${skipped} duplicate episodes`);

  return migrated;
}

// Run migration
if (require.main === module) {
  migrateSQLiteToMySQL();
}

module.exports = { migrateSQLiteToMySQL };

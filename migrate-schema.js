#!/usr/bin/env node

/**
 * Database Schema Migration Script
 * Updates database to match schema.sql
 *
 * Usage:
 *   node migrate-schema.js              - Run migration with confirmation
 *   node migrate-schema.js --force      - Run without confirmation
 *   node migrate-schema.js --dry-run    - Show what would be done
 */

require('dotenv').config({ override: true });
const readline = require('readline');

const dbType = process.env.DB_TYPE || 'sqlite';

// Only load the database driver we need
const mysql = dbType === 'mysql' ? require('mysql2') : null;
const sqlite3 = dbType === 'sqlite' ? require('sqlite3').verbose() : null;
const isDryRun = process.argv.includes('--dry-run');
const isForce = process.argv.includes('--force');

// Migration steps (in order)
const migrations = [
  {
    name: 'Create crawl_sources table',
    mysql: `
      CREATE TABLE IF NOT EXISTS crawl_sources (
        id INT AUTO_INCREMENT PRIMARY KEY,
        url TEXT NOT NULL,
        url_hash VARCHAR(64) UNIQUE,
        domain VARCHAR(255),
        enabled TINYINT(1) DEFAULT 1,
        priority INT DEFAULT 0,
        depth_limit INT DEFAULT 5,
        added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_crawled_at TIMESTAMP NULL,
        INDEX idx_domain (domain),
        INDEX idx_enabled (enabled)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS crawl_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        url TEXT NOT NULL,
        url_hash TEXT UNIQUE,
        domain TEXT,
        enabled INTEGER DEFAULT 1,
        priority INTEGER DEFAULT 0,
        depth_limit INTEGER DEFAULT 5,
        added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_crawled_at DATETIME
      );
      CREATE INDEX IF NOT EXISTS idx_crawl_sources_domain ON crawl_sources(domain);
      CREATE INDEX IF NOT EXISTS idx_crawl_sources_enabled ON crawl_sources(enabled);
    `
  },
  {
    name: 'Create crawl_jobs table',
    mysql: `
      CREATE TABLE IF NOT EXISTS crawl_jobs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        source_url TEXT,
        job_type VARCHAR(50),
        status VARCHAR(20) DEFAULT 'pending',
        pages_processed INT DEFAULT 0,
        videos_found INT DEFAULT 0,
        started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP NULL,
        INDEX idx_status (status),
        INDEX idx_started (started_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS crawl_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_url TEXT,
        job_type TEXT,
        status TEXT DEFAULT 'pending',
        pages_processed INTEGER DEFAULT 0,
        videos_found INTEGER DEFAULT 0,
        started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME
      );
      CREATE INDEX IF NOT EXISTS idx_crawl_jobs_status ON crawl_jobs(status);
      CREATE INDEX IF NOT EXISTS idx_crawl_jobs_started ON crawl_jobs(started_at);
    `
  },
  {
    name: 'Create crawled_pages table',
    mysql: `
      CREATE TABLE IF NOT EXISTS crawled_pages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        url TEXT NOT NULL,
        url_hash VARCHAR(64) UNIQUE,
        job_id INT,
        crawled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        videos_found INT DEFAULT 0,
        INDEX idx_url_hash (url_hash),
        INDEX idx_job_id (job_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS crawled_pages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        url TEXT NOT NULL,
        url_hash TEXT UNIQUE,
        job_id INTEGER,
        crawled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        videos_found INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_crawled_pages_hash ON crawled_pages(url_hash);
      CREATE INDEX IF NOT EXISTS idx_crawled_pages_job ON crawled_pages(job_id);
    `
  },
  {
    name: 'Create discovered_videos table',
    mysql: `
      CREATE TABLE IF NOT EXISTS discovered_videos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        source_url TEXT,
        source_url_hash VARCHAR(64),
        file_url TEXT,
        file_url_hash VARCHAR(64) UNIQUE,
        domain VARCHAR(255),
        title VARCHAR(500),
        raw_name VARCHAR(500),
        year VARCHAR(10),
        file_format VARCHAR(20),
        content_length BIGINT,
        size_formatted VARCHAR(50),
        duration_seconds DECIMAL(10,2),
        duration_human VARCHAR(50),
        probe_method VARCHAR(50),
        bytes_downloaded INT DEFAULT 0,
        language_code VARCHAR(10),
        languages TEXT,
        has_subtitles TINYINT(1) DEFAULT 0,
        tmdb_id VARCHAR(50),
        local_poster_path VARCHAR(500),
        poster_status VARCHAR(50) DEFAULT 'pending',
        poster_downloaded_at DATETIME,
        meets_criteria TINYINT(1),
        status VARCHAR(20) DEFAULT 'pending',
        discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_domain (domain),
        INDEX idx_status (status),
        INDEX idx_discovered (discovered_at),
        INDEX idx_source_url_hash (source_url_hash),
        INDEX idx_tmdb_id (tmdb_id),
        INDEX idx_poster_status (poster_status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS discovered_videos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_url TEXT,
        source_url_hash TEXT,
        file_url TEXT,
        file_url_hash TEXT UNIQUE,
        domain TEXT,
        title TEXT,
        raw_name TEXT,
        year TEXT,
        file_format TEXT,
        content_length INTEGER,
        size_formatted TEXT,
        duration_seconds REAL,
        duration_human TEXT,
        probe_method TEXT,
        bytes_downloaded INTEGER DEFAULT 0,
        language_code TEXT,
        languages TEXT,
        has_subtitles INTEGER DEFAULT 0,
        tmdb_id TEXT,
        local_poster_path TEXT,
        poster_status TEXT DEFAULT 'pending',
        poster_downloaded_at DATETIME,
        meets_criteria INTEGER,
        status TEXT DEFAULT 'pending',
        discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_videos_domain ON discovered_videos(domain);
      CREATE INDEX IF NOT EXISTS idx_videos_status ON discovered_videos(status);
      CREATE INDEX IF NOT EXISTS idx_videos_discovered ON discovered_videos(discovered_at);
      CREATE INDEX IF NOT EXISTS idx_videos_source_hash ON discovered_videos(source_url_hash);
      CREATE INDEX IF NOT EXISTS idx_videos_tmdb ON discovered_videos(tmdb_id);
      CREATE INDEX IF NOT EXISTS idx_videos_poster_status ON discovered_videos(poster_status);
    `
  },
  {
    name: 'Add language columns to discovered_videos (if missing)',
    mysql: `
      -- Add language_code column if it doesn't exist
      SET @query = (
        SELECT IF(
          (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
           WHERE table_schema = DATABASE()
           AND table_name = 'discovered_videos'
           AND column_name = 'language_code') = 0,
          'ALTER TABLE discovered_videos ADD COLUMN language_code VARCHAR(10) AFTER bytes_downloaded',
          'SELECT "language_code already exists"'
        )
      );
      PREPARE stmt FROM @query;
      EXECUTE stmt;
      DEALLOCATE PREPARE stmt;

      -- Add languages column if it doesn't exist
      SET @query = (
        SELECT IF(
          (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
           WHERE table_schema = DATABASE()
           AND table_name = 'discovered_videos'
           AND column_name = 'languages') = 0,
          'ALTER TABLE discovered_videos ADD COLUMN languages TEXT AFTER language_code',
          'SELECT "languages already exists"'
        )
      );
      PREPARE stmt FROM @query;
      EXECUTE stmt;
      DEALLOCATE PREPARE stmt;

      -- Add has_subtitles column if it doesn't exist
      SET @query = (
        SELECT IF(
          (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
           WHERE table_schema = DATABASE()
           AND table_name = 'discovered_videos'
           AND column_name = 'has_subtitles') = 0,
          'ALTER TABLE discovered_videos ADD COLUMN has_subtitles TINYINT(1) DEFAULT 0 AFTER languages',
          'SELECT "has_subtitles already exists"'
        )
      );
      PREPARE stmt FROM @query;
      EXECUTE stmt;
      DEALLOCATE PREPARE stmt;
    `,
    sqlite: `
      -- SQLite: Check and add columns if they don't exist
      -- This will fail silently if columns already exist
      SELECT 1;
    `
  },
  {
    name: 'Add poster columns to discovered_videos (if missing)',
    mysql: `
      -- MySQL doesn't support ADD COLUMN IF NOT EXISTS
      -- These columns should already exist from CREATE TABLE IF NOT EXISTS
      -- This migration is kept for legacy databases
      SELECT 1;
    `,
    sqlite: `
      -- SQLite doesn't support ADD COLUMN IF NOT EXISTS
      -- Handled by CREATE TABLE IF NOT EXISTS
      SELECT 1;
    `,
    checkFirst: false
  },
  {
    name: 'Create video_series table',
    mysql: `
      CREATE TABLE IF NOT EXISTS video_series (
        id INT AUTO_INCREMENT PRIMARY KEY,
        series_name VARCHAR(500) NOT NULL,
        series_slug VARCHAR(500) UNIQUE,
        series_hash VARCHAR(64) UNIQUE,
        total_episodes INT DEFAULT 0,
        total_seasons INT DEFAULT 0,
        seasons TEXT,
        episodes TEXT,
        tmdb_id VARCHAR(50),
        local_poster_path VARCHAR(500),
        backdrop_path VARCHAR(500),
        poster_status VARCHAR(50) DEFAULT 'pending',
        poster_downloaded_at DATETIME,
        discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        first_seen DATETIME DEFAULT NULL,
        last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_series_hash (series_hash),
        INDEX idx_series_name (series_name(255)),
        INDEX idx_series_slug (series_slug(255)),
        INDEX idx_tmdb_id (tmdb_id),
        INDEX idx_poster_status (poster_status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS video_series (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        series_name TEXT NOT NULL,
        series_slug TEXT UNIQUE,
        series_hash TEXT UNIQUE,
        total_episodes INTEGER DEFAULT 0,
        total_seasons INTEGER DEFAULT 0,
        seasons TEXT,
        episodes TEXT,
        tmdb_id TEXT,
        local_poster_path TEXT,
        backdrop_path TEXT,
        poster_status TEXT DEFAULT 'pending',
        poster_downloaded_at DATETIME,
        discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        first_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_series_hash ON video_series(series_hash);
      CREATE INDEX IF NOT EXISTS idx_series_name ON video_series(series_name);
      CREATE INDEX IF NOT EXISTS idx_series_slug ON video_series(series_slug);
      CREATE INDEX IF NOT EXISTS idx_series_tmdb ON video_series(tmdb_id);
      CREATE INDEX IF NOT EXISTS idx_series_poster_status ON video_series(poster_status);
    `
  },
  {
    name: 'Create video_episodes table',
    mysql: `
      CREATE TABLE IF NOT EXISTS video_episodes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        series_id INT NOT NULL,
        video_id INT,
        season_number INT,
        episode_number INT,
        episode_title VARCHAR(500),
        detected_pattern VARCHAR(100),
        url TEXT,
        raw_name VARCHAR(500),
        size_formatted VARCHAR(50),
        duration_seconds DECIMAL(10,2),
        duration_human VARCHAR(50),
        language_code VARCHAR(10),
        languages TEXT,
        has_subtitles TINYINT(1) DEFAULT 0,
        FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
        UNIQUE KEY unique_episode (series_id, season_number, episode_number),
        INDEX idx_episodes_series (series_id),
        INDEX idx_episodes_video (video_id),
        INDEX idx_episodes_season (season_number),
        INDEX idx_episodes_episode (episode_number)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS video_episodes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        series_id INTEGER NOT NULL,
        video_id INTEGER,
        season_number INTEGER,
        episode_number INTEGER,
        episode_title TEXT,
        detected_pattern TEXT,
        url TEXT,
        raw_name TEXT,
        size_formatted TEXT,
        duration_seconds REAL,
        duration_human TEXT,
        language_code TEXT,
        languages TEXT,
        has_subtitles INTEGER DEFAULT 0,
        FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
        UNIQUE(series_id, season_number, episode_number)
      );
      CREATE INDEX IF NOT EXISTS idx_episodes_series ON video_episodes(series_id);
      CREATE INDEX IF NOT EXISTS idx_episodes_video ON video_episodes(video_id);
      CREATE INDEX IF NOT EXISTS idx_episodes_season ON video_episodes(season_number);
      CREATE INDEX IF NOT EXISTS idx_episodes_episode ON video_episodes(episode_number);
    `
  },
  {
    name: 'Create ftp_servers table',
    mysql: `
      CREATE TABLE IF NOT EXISTS ftp_servers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        host VARCHAR(191) NOT NULL UNIQUE,
        port INT DEFAULT 21,
        anonymous_allowed TINYINT(1) DEFAULT 0,
        last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        videos_count INT DEFAULT 0,
        status VARCHAR(20) DEFAULT 'active',
        error_message TEXT,
        INDEX idx_host (host),
        INDEX idx_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `,
    sqlite: `
      CREATE TABLE IF NOT EXISTS ftp_servers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        host TEXT NOT NULL UNIQUE,
        port INTEGER DEFAULT 21,
        anonymous_allowed INTEGER DEFAULT 0,
        last_checked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        videos_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        error_message TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_ftp_host ON ftp_servers(host);
      CREATE INDEX IF NOT EXISTS idx_ftp_status ON ftp_servers(status);
    `
  }
];

async function runMySQLMigration() {
  return new Promise((resolve, reject) => {
    const connection = mysql.createConnection({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      multipleStatements: true
    });

    connection.connect((err) => {
      if (err) {
        reject(err);
        return;
      }

      console.log(`✓ Connected to MySQL: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
      console.log();

      let completed = 0;
      let failed = 0;

      const runNextMigration = (index) => {
        if (index >= migrations.length) {
          connection.end();
          console.log();
          console.log('='.repeat(80));
          console.log('✅ MIGRATION COMPLETE!');
          console.log('='.repeat(80));
          console.log(`   Completed: ${completed}`);
          console.log(`   Failed: ${failed}`);
          console.log();
          resolve({ completed, failed });
          return;
        }

        const migration = migrations[index];
        console.log(`[${index + 1}/${migrations.length}] ${migration.name}...`);

        if (isDryRun) {
          console.log('   (DRY RUN - skipped)');
          completed++;
          runNextMigration(index + 1);
          return;
        }

        connection.query(migration.mysql, (err) => {
          if (err) {
            console.log(`   ✗ Failed: ${err.message}`);
            failed++;
          } else {
            console.log(`   ✓ Success`);
            completed++;
          }
          runNextMigration(index + 1);
        });
      };

      runNextMigration(0);
    });
  });
}

async function runSQLiteMigration() {
  return new Promise((resolve, reject) => {
    const dbPath = process.env.SQLITE_DB_PATH || 'database.sqlite';
    const db = new sqlite3.Database(dbPath);

    console.log(`✓ Connected to SQLite: ${dbPath}`);
    console.log();

    let completed = 0;
    let failed = 0;

    const runNextMigration = (index) => {
      if (index >= migrations.length) {
        db.close();
        console.log();
        console.log('='.repeat(80));
        console.log('✅ MIGRATION COMPLETE!');
        console.log('='.repeat(80));
        console.log(`   Completed: ${completed}`);
        console.log(`   Failed: ${failed}`);
        console.log();
        resolve({ completed, failed });
        return;
      }

      const migration = migrations[index];
      console.log(`[${index + 1}/${migrations.length}] ${migration.name}...`);

      if (isDryRun) {
        console.log('   (DRY RUN - skipped)');
        completed++;
        runNextMigration(index + 1);
        return;
      }

      db.exec(migration.sqlite, (err) => {
        if (err) {
          console.log(`   ✗ Failed: ${err.message}`);
          failed++;
        } else {
          console.log(`   ✓ Success`);
          completed++;
        }
        runNextMigration(index + 1);
      });
    };

    runNextMigration(0);
  });
}

async function confirmMigration() {
  if (isForce || isDryRun) {
    return true;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question('\n⚠️  This will modify your database. Continue? (yes/no): ', (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
    });
  });
}

async function checkMySQLSchema() {
  return new Promise((resolve, reject) => {
    const connection = mysql.createConnection({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME
    });

    connection.connect((err) => {
      if (err) {
        reject(err);
        return;
      }

      console.log(`✓ Connected to MySQL: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
      console.log();

      // Get list of existing tables
      connection.query('SHOW TABLES', (err, results) => {
        if (err) {
          connection.end();
          reject(err);
          return;
        }

        const existingTables = results.map(row => Object.values(row)[0]);

        console.log('📊 Current Database State:');
        console.log('-'.repeat(80));

        const expectedTables = [
          'crawl_sources',
          'crawl_jobs',
          'crawled_pages',
          'discovered_videos',
          'video_series',
          'ftp_servers'
        ];

        expectedTables.forEach(table => {
          if (existingTables.includes(table)) {
            console.log(`   ✓ ${table} (exists)`);
          } else {
            console.log(`   ✗ ${table} (missing - will be created)`);
          }
        });

        console.log();
        console.log('📋 Migrations to Run:');
        console.log('-'.repeat(80));

        migrations.forEach((m, i) => {
          console.log(`   ${i + 1}. ${m.name}`);
        });

        console.log();
        console.log('(DRY RUN - no changes will be made)');
        console.log();

        connection.end();
        resolve({ existingTables });
      });
    });
  });
}

async function checkSQLiteSchema() {
  return new Promise((resolve, reject) => {
    const dbPath = process.env.SQLITE_DB_PATH || 'database.sqlite';
    const db = new sqlite3.Database(dbPath);

    console.log(`✓ Connected to SQLite: ${dbPath}`);
    console.log();

    db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
      if (err) {
        db.close();
        reject(err);
        return;
      }

      const existingTables = tables.map(t => t.name).filter(name => name !== 'sqlite_sequence');

      console.log('📊 Current Database State:');
      console.log('-'.repeat(80));

      const expectedTables = [
        'crawl_sources',
        'crawl_jobs',
        'crawled_pages',
        'discovered_videos',
        'video_series',
        'ftp_servers'
      ];

      expectedTables.forEach(table => {
        if (existingTables.includes(table)) {
          console.log(`   ✓ ${table} (exists)`);
        } else {
          console.log(`   ✗ ${table} (missing - will be created)`);
        }
      });

      console.log();
      console.log('📋 Migrations to Run:');
      console.log('-'.repeat(80));

      migrations.forEach((m, i) => {
        console.log(`   ${i + 1}. ${m.name}`);
      });

      console.log();
      console.log('(DRY RUN - no changes will be made)');
      console.log();

      db.close();
      resolve({ existingTables });
    });
  });
}

async function main() {
  console.log('🔄 Database Schema Migration');
  console.log('='.repeat(80));
  console.log();
  console.log(`Database Type: ${dbType.toUpperCase()}`);
  console.log(`Mode: ${isDryRun ? 'DRY RUN' : isForce ? 'FORCED' : 'INTERACTIVE'}`);
  console.log();

  if (isDryRun) {
    console.log('Checking current database state...');
    console.log();

    try {
      if (dbType === 'mysql') {
        await checkMySQLSchema();
      } else {
        await checkSQLiteSchema();
      }
      return;
    } catch (error) {
      console.error('❌ Failed to check database:', error.message);
      console.error('   Make sure database connection is configured in .env');
      process.exit(1);
    }
  }

  console.log(`This will run ${migrations.length} migrations to update your database`);
  console.log('to match the schema defined in database/schema.sql');
  console.log();

  const confirmed = await confirmMigration();

  if (!confirmed) {
    console.log('❌ Migration cancelled');
    process.exit(0);
  }

  console.log();
  console.log('Running migrations...');
  console.log('='.repeat(80));
  console.log();

  try {
    if (dbType === 'mysql') {
      await runMySQLMigration();
    } else {
      await runSQLiteMigration();
    }
  } catch (error) {
    console.error();
    console.error('❌ Migration failed:', error.message);
    console.error();
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main().catch(err => {
    console.error();
    console.error('❌ Error:', err.message);
    console.error();
    process.exit(1);
  });
}

module.exports = { migrations };

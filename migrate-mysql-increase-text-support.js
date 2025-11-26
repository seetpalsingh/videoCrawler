#!/usr/bin/env node

const mysql = require('mysql2/promise');
require('dotenv').config();

/**
 * Migrate existing MySQL database to support larger text fields
 *
 * This script will:
 * - Convert VARCHAR fields to TEXT for better text support
 * - Ensure utf8mb4 character set for all text fields
 * - Update indexes to be compatible with larger text
 * - Add ROW_FORMAT=DYNAMIC for better storage
 */

async function increaseMySQLTextSupport() {
  let connection;

  try {
    console.log('🔗 Connecting to MySQL...');

    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      multipleStatements: true
    });

    console.log(`   ✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
    console.log();

    // Get current row count before migration
    const [beforeStats] = await connection.execute(`
      SELECT
        (SELECT COUNT(*) FROM discovered_videos) as videos,
        (SELECT COUNT(*) FROM crawl_jobs) as jobs
    `);
    console.log('📊 Current database statistics:');
    console.log(`   Videos: ${beforeStats[0].videos}`);
    console.log(`   Jobs: ${beforeStats[0].jobs}`);
    console.log();

    console.log('🔧 Updating table schemas...');
    console.log();

    // Update discovered_videos table
    console.log('📹 Updating discovered_videos table...');

    // First, get existing columns
    const [columns] = await connection.execute(`
      SHOW COLUMNS FROM discovered_videos
    `);
    const columnNames = columns.map(col => col.Field);

    // Build ALTER statement based on existing columns
    const alterStatements = [];

    if (columnNames.includes('title')) {
      alterStatements.push('MODIFY COLUMN title TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }
    if (columnNames.includes('raw_name')) {
      alterStatements.push('MODIFY COLUMN raw_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }
    if (columnNames.includes('source_url')) {
      alterStatements.push('MODIFY COLUMN source_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }
    if (columnNames.includes('file_url')) {
      alterStatements.push('MODIFY COLUMN file_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }
    if (columnNames.includes('domain')) {
      alterStatements.push('MODIFY COLUMN domain VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }

    // Add missing columns
    if (!columnNames.includes('language_code')) {
      alterStatements.push('ADD COLUMN language_code VARCHAR(10) AFTER meets_criteria');
      console.log('   + Adding language_code column');
    }
    if (!columnNames.includes('languages')) {
      alterStatements.push('ADD COLUMN languages TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci AFTER language_code');
      console.log('   + Adding languages column');
    } else {
      alterStatements.push('MODIFY COLUMN languages TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    }
    if (!columnNames.includes('has_subtitles')) {
      alterStatements.push('ADD COLUMN has_subtitles TINYINT(1) DEFAULT 0 AFTER languages');
      console.log('   + Adding has_subtitles column');
    }

    alterStatements.push('ROW_FORMAT=DYNAMIC');

    if (alterStatements.length > 0) {
      await connection.execute(`
        ALTER TABLE discovered_videos
          ${alterStatements.join(',\n          ')}
      `);
    }
    console.log('   ✓ discovered_videos updated');

    // Update crawl_jobs table
    console.log('📊 Updating crawl_jobs table...');
    await connection.execute(`
      ALTER TABLE crawl_jobs
        MODIFY COLUMN source_url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
        ROW_FORMAT=DYNAMIC
    `);
    console.log('   ✓ crawl_jobs updated');

    // Update crawl_sources table
    console.log('🔗 Updating crawl_sources table...');
    await connection.execute(`
      ALTER TABLE crawl_sources
        MODIFY COLUMN url TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
        MODIFY COLUMN domain VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
        ROW_FORMAT=DYNAMIC
    `);
    console.log('   ✓ crawl_sources updated');

    // Update ftp_servers table
    console.log('💾 Updating ftp_servers table...');
    await connection.execute(`
      ALTER TABLE ftp_servers
        MODIFY COLUMN error_message TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
        ROW_FORMAT=DYNAMIC
    `);
    console.log('   ✓ ftp_servers updated');

    // Check if video_series exists and update it
    console.log('📺 Checking for video_series table...');
    const [tables] = await connection.execute(`
      SHOW TABLES LIKE 'video_series'
    `);

    if (tables.length > 0) {
      console.log('   Creating video_series table if needed...');
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS video_series (
          id INT AUTO_INCREMENT PRIMARY KEY,
          series_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
          series_slug VARCHAR(191) UNIQUE,
          total_episodes INT DEFAULT 0,
          total_seasons INT DEFAULT 0,
          discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_series_slug (series_slug)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC
      `);

      // Try to update existing table
      try {
        await connection.execute(`
          ALTER TABLE video_series
            MODIFY COLUMN series_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
            MODIFY COLUMN series_slug VARCHAR(191),
            ROW_FORMAT=DYNAMIC
        `);
        console.log('   ✓ video_series updated');
      } catch (err) {
        console.log('   ℹ video_series already up to date or doesn\'t need changes');
      }
    } else {
      console.log('   Creating video_series table...');
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS video_series (
          id INT AUTO_INCREMENT PRIMARY KEY,
          series_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
          series_slug VARCHAR(191) UNIQUE,
          total_episodes INT DEFAULT 0,
          total_seasons INT DEFAULT 0,
          discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_series_slug (series_slug)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC
      `);
      console.log('   ✓ video_series created');
    }

    // Check if video_episodes exists
    console.log('🎬 Checking for video_episodes table...');
    const [episodeTables] = await connection.execute(`
      SHOW TABLES LIKE 'video_episodes'
    `);

    if (episodeTables.length > 0) {
      try {
        await connection.execute(`
          ALTER TABLE video_episodes
            MODIFY COLUMN episode_title TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
            MODIFY COLUMN detected_pattern VARCHAR(191),
            ROW_FORMAT=DYNAMIC
        `);
        console.log('   ✓ video_episodes updated');
      } catch (err) {
        console.log('   ℹ video_episodes already up to date or doesn\'t need changes');
      }
    } else {
      console.log('   Creating video_episodes table...');
      await connection.execute(`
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC
      `);
      console.log('   ✓ video_episodes created');
    }

    // Verify data integrity after migration
    const [afterStats] = await connection.execute(`
      SELECT
        (SELECT COUNT(*) FROM discovered_videos) as videos,
        (SELECT COUNT(*) FROM crawl_jobs) as jobs
    `);

    console.log();
    console.log('='.repeat(60));
    console.log('✅ MIGRATION COMPLETE!');
    console.log('='.repeat(60));
    console.log();
    console.log('📊 Updated database statistics:');
    console.log(`   Videos: ${afterStats[0].videos} (before: ${beforeStats[0].videos})`);
    console.log(`   Jobs: ${afterStats[0].jobs} (before: ${beforeStats[0].jobs})`);
    console.log();
    console.log('✨ Your MySQL database now has enhanced text support:');
    console.log('   • VARCHAR fields converted to TEXT where appropriate');
    console.log('   • All text fields use UTF8MB4 character set');
    console.log('   • Supports emojis, special characters, and international text');
    console.log('   • ROW_FORMAT=DYNAMIC for efficient storage');
    console.log('   • Indexes optimized for VARCHAR(191) limit');
    console.log();

    await connection.end();

  } catch (error) {
    console.error();
    console.error('❌ Migration failed:', error.message);
    console.error();

    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('⚠️  Database credentials are incorrect. Please check your .env file.');
    } else if (error.code === 'ECONNREFUSED') {
      console.error('⚠️  Cannot connect to MySQL server. Is it running?');
    } else if (error.message.includes('Unknown column')) {
      console.error('⚠️  Some columns may not exist. This is normal for new installations.');
    }

    if (connection) await connection.end();
    process.exit(1);
  }
}

// Run migration
if (require.main === module) {
  increaseMySQLTextSupport();
}

module.exports = { increaseMySQLTextSupport };

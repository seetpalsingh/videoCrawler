#!/usr/bin/env node

require('dotenv').config({ override: true });
const mysql = require('mysql2/promise');

/**
 * Add poster-related columns to database tables
 */
async function migratePosterColumns() {
  let connection;

  try {
    console.log('🔄 Database Migration: Add Poster Columns');
    console.log('='.repeat(80));
    console.log();

    console.log('🔗 Connecting to MySQL...');
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
    });

    console.log(`✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
    console.log();

    // Migration for discovered_videos table
    console.log('📋 Migrating discovered_videos table...');

    const videosMigrations = [
      {
        name: 'tmdb_id column',
        sql: `ALTER TABLE discovered_videos ADD COLUMN tmdb_id VARCHAR(50) AFTER year`
      },
      {
        name: 'local_poster_path column',
        sql: `ALTER TABLE discovered_videos ADD COLUMN local_poster_path VARCHAR(500) AFTER tmdb_id`
      },
      {
        name: 'poster_status column',
        sql: `ALTER TABLE discovered_videos ADD COLUMN poster_status VARCHAR(50) DEFAULT 'pending' AFTER local_poster_path`
      },
      {
        name: 'poster_downloaded_at column',
        sql: `ALTER TABLE discovered_videos ADD COLUMN poster_downloaded_at DATETIME AFTER poster_status`
      },
      {
        name: 'tmdb_id index',
        sql: `CREATE INDEX idx_tmdb_id ON discovered_videos(tmdb_id)`
      },
      {
        name: 'poster_status index',
        sql: `CREATE INDEX idx_poster_status ON discovered_videos(poster_status)`
      }
    ];

    for (const migration of videosMigrations) {
      try {
        await connection.execute(migration.sql);
        console.log(`   ✓ Added ${migration.name}`);
      } catch (error) {
        if (error.code === 'ER_DUP_FIELDNAME' || error.code === 'ER_DUP_KEYNAME') {
          console.log(`   ⊙ ${migration.name} already exists (skipped)`);
        } else {
          throw error;
        }
      }
    }

    console.log();

    // Migration for video_series table
    console.log('📋 Migrating video_series table...');

    const seriesMigrations = [
      {
        name: 'tmdb_id column',
        sql: `ALTER TABLE video_series ADD COLUMN tmdb_id VARCHAR(50) AFTER series_slug`
      },
      {
        name: 'local_poster_path column',
        sql: `ALTER TABLE video_series ADD COLUMN local_poster_path VARCHAR(500) AFTER tmdb_id`
      },
      {
        name: 'backdrop_path column',
        sql: `ALTER TABLE video_series ADD COLUMN backdrop_path VARCHAR(500) AFTER local_poster_path`
      },
      {
        name: 'poster_status column',
        sql: `ALTER TABLE video_series ADD COLUMN poster_status VARCHAR(50) DEFAULT 'pending' AFTER backdrop_path`
      },
      {
        name: 'poster_downloaded_at column',
        sql: `ALTER TABLE video_series ADD COLUMN poster_downloaded_at DATETIME AFTER poster_status`
      },
      {
        name: 'tmdb_id index',
        sql: `CREATE INDEX idx_series_tmdb_id ON video_series(tmdb_id)`
      }
    ];

    for (const migration of seriesMigrations) {
      try {
        await connection.execute(migration.sql);
        console.log(`   ✓ Added ${migration.name}`);
      } catch (error) {
        if (error.code === 'ER_DUP_FIELDNAME' || error.code === 'ER_DUP_KEYNAME') {
          console.log(`   ⊙ ${migration.name} already exists (skipped)`);
        } else {
          throw error;
        }
      }
    }

    console.log();
    console.log('='.repeat(80));
    console.log('✅ MIGRATION COMPLETE!');
    console.log('='.repeat(80));
    console.log();
    console.log('📊 Summary:');
    console.log('   ✓ discovered_videos: tmdb_id, local_poster_path, poster_status, poster_downloaded_at');
    console.log('   ✓ video_series: tmdb_id, local_poster_path, backdrop_path, poster_status, poster_downloaded_at');
    console.log();
    console.log('Next steps:');
    console.log('1. Run: node download-posters.js');
    console.log('2. Check: public/posters/ directory for downloaded images');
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
    } else if (error.code === 'ER_NO_SUCH_TABLE') {
      console.error('⚠️  Table does not exist. Please run initial schema creation first.');
    }

    if (connection) await connection.end();
    process.exit(1);
  }
}

// Run migration
if (require.main === module) {
  migratePosterColumns();
}

module.exports = { migratePosterColumns };

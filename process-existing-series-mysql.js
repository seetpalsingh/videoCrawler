#!/usr/bin/env node

require('dotenv').config({ override: true });
const mysql = require('mysql2/promise');
const SeriesParser = require('./services/seriesParser');

/**
 * Process existing videos in MySQL database for series detection
 */

async function processExistingSeriesMySQL() {
  let connection;

  try {
    console.log('🔗 Connecting to MySQL...');

    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
    });

    console.log(`   ✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
    console.log();

    // Get all videos from database
    console.log('📹 Fetching all videos...');
    const [videos] = await connection.execute('SELECT * FROM discovered_videos ORDER BY id ASC');
    console.log(`   Found ${videos.length} videos`);
    console.log();

    const seriesParser = new SeriesParser();
    let processed = 0;
    let seriesDetected = 0;

    console.log('🔍 Processing videos for series detection...');
    console.log();

    for (const video of videos) {
      try {
        // Parse episode info
        const episodeInfo = seriesParser.parseEpisodeInfo(
          video.raw_name || '',
          video.path || '',
          video.file_url || ''
        );

        if (episodeInfo) {
          // Find or create series
          const [existingSeries] = await connection.execute(
            'SELECT * FROM video_series WHERE series_name = ?',
            [episodeInfo.seriesName]
          );

          let seriesId;
          if (existingSeries.length > 0) {
            seriesId = existingSeries[0].id;
          } else {
            // Create new series
            const slug = seriesParser.slugify(episodeInfo.seriesName);
            const [result] = await connection.execute(
              'INSERT INTO video_series (series_name, series_slug) VALUES (?, ?) ON DUPLICATE KEY UPDATE series_name = VALUES(series_name)',
              [episodeInfo.seriesName, slug]
            );
            seriesId = result.insertId;
          }

          // Create episode link
          await connection.execute(
            `INSERT INTO video_episodes
             (series_id, video_id, season_number, episode_number, episode_title, detected_pattern)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               episode_title = VALUES(episode_title),
               detected_pattern = VALUES(detected_pattern)`,
            [
              seriesId,
              video.id,
              episodeInfo.season,
              episodeInfo.episode,
              video.title || video.raw_name,
              episodeInfo.pattern,
            ]
          );

          // Update series counts
          const [counts] = await connection.execute(
            `SELECT
               COUNT(DISTINCT season_number) as totalSeasons,
               COUNT(*) as totalEpisodes
             FROM video_episodes
             WHERE series_id = ?`,
            [seriesId]
          );

          await connection.execute(
            'UPDATE video_series SET total_seasons = ?, total_episodes = ? WHERE id = ?',
            [counts[0].totalSeasons, counts[0].totalEpisodes, seriesId]
          );

          seriesDetected++;
          console.log(
            `   ✓ ${episodeInfo.seriesName} S${episodeInfo.season}E${episodeInfo.episode}`
          );
        }

        processed++;
        if (processed % 50 === 0) {
          console.log(`   Processed ${processed}/${videos.length} videos...`);
        }
      } catch (error) {
        console.error(`   ✗ Error processing ${video.raw_name}:`, error.message);
      }
    }

    console.log();
    console.log('='.repeat(60));
    console.log('✅ PROCESSING COMPLETE!');
    console.log('='.repeat(60));
    console.log();
    console.log(`📊 Statistics:`);
    console.log(`   Total videos processed: ${processed}`);
    console.log(`   Series episodes detected: ${seriesDetected}`);
    console.log();

    // Show series stats
    const [series] = await connection.execute(
      'SELECT * FROM video_series ORDER BY series_name ASC'
    );

    if (series.length > 0) {
      console.log(`📺 Created ${series.length} series:`);
      series.forEach((s) => {
        console.log(
          `   • ${s.series_name}: ${s.total_seasons} season(s), ${s.total_episodes} episode(s)`
        );
      });
    } else {
      console.log('ℹ️  No series detected in the database.');
    }
    console.log();

    await connection.end();
  } catch (error) {
    console.error();
    console.error('❌ Processing failed:', error.message);
    console.error();

    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('⚠️  Database credentials are incorrect. Please check your .env file.');
    } else if (error.code === 'ECONNREFUSED') {
      console.error('⚠️  Cannot connect to MySQL server. Is it running?');
    }

    if (connection) await connection.end();
    process.exit(1);
  }
}

// Run processing
if (require.main === module) {
  processExistingSeriesMySQL();
}

module.exports = { processExistingSeriesMySQL };

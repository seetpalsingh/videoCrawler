#!/usr/bin/env node

require('dotenv').config({ override: true });
const mysql = require('mysql2/promise');

/**
 * Fix corrupted episode titles in the database
 * Updates video_episodes.episode_title to match the actual video title from discovered_videos
 */

async function fixEpisodeTitles() {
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

    console.log(`✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);
    console.log();

    // Get all episode records with their video titles
    console.log('📋 Fetching episode data...');
    const [episodes] = await connection.execute(`
      SELECT
        ve.id as episode_id,
        ve.episode_title as current_title,
        dv.title as correct_title,
        dv.raw_name,
        vs.series_name
      FROM video_episodes ve
      JOIN discovered_videos dv ON ve.video_id = dv.id
      JOIN video_series vs ON ve.series_id = vs.id
      WHERE ve.episode_title != dv.title AND ve.episode_title != dv.raw_name
      ORDER BY vs.series_name, ve.season_number, ve.episode_number
    `);

    console.log(`Found ${episodes.length} episodes with incorrect titles`);
    console.log();

    if (episodes.length === 0) {
      console.log('✅ No corrupted episode titles found!');
      await connection.end();
      return;
    }

    // Show what will be fixed
    console.log('📝 Episodes to be fixed:');
    console.log('='.repeat(80));
    episodes.forEach((ep, index) => {
      console.log(`\n${index + 1}. Series: ${ep.series_name}`);
      console.log(`   Current (wrong): ${ep.current_title}`);
      console.log(`   Will be changed to: ${ep.correct_title || ep.raw_name}`);
    });
    console.log();
    console.log('='.repeat(80));
    console.log();

    // Confirm before proceeding
    console.log('⚠️  This will update the episode_title column in the database.');
    console.log('   Press Ctrl+C to cancel, or wait 5 seconds to continue...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Fix the episode titles
    console.log();
    console.log('🔧 Updating episode titles...');

    let fixed = 0;
    for (const ep of episodes) {
      const newTitle = ep.correct_title || ep.raw_name;
      await connection.execute(
        'UPDATE video_episodes SET episode_title = ? WHERE id = ?',
        [newTitle, ep.episode_id]
      );
      fixed++;
      console.log(`   ✓ Fixed episode ${fixed}/${episodes.length}`);
    }

    console.log();
    console.log('='.repeat(80));
    console.log('✅ SUCCESSFULLY FIXED!');
    console.log('='.repeat(80));
    console.log();
    console.log(`📊 Summary:`);
    console.log(`   Total episodes fixed: ${fixed}`);
    console.log();

    await connection.end();
  } catch (error) {
    console.error();
    console.error('❌ Fix failed:', error.message);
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

// Run fix
if (require.main === module) {
  fixEpisodeTitles();
}

module.exports = { fixEpisodeTitles };

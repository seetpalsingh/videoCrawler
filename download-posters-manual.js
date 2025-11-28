#!/usr/bin/env node

/**
 * Manual Poster Download Script
 * Download posters for specific videos by ID or criteria
 */

require('dotenv').config({ override: true });
const db = require('./services/database');
const tmdbService = require('./services/tmdbService');
const seriesParser = require('./services/seriesParser');

/**
 * Download posters for specific video IDs
 * @param {Array<number>} videoIds - Array of video database IDs
 */
async function downloadPostersForVideos(videoIds) {
  console.log('🎬 Manual Poster Download');
  console.log('='.repeat(80));
  console.log(`Downloading posters for ${videoIds.length} specific videos...`);
  console.log();

  let downloaded = 0;
  let failed = 0;
  let notFound = 0;

  for (const videoId of videoIds) {
    try {
      // Get video from database
      const videos = await db.getVideos({ limit: 1000 }); // Adjust if needed
      const video = videos.find(v => v.id === videoId);

      if (!video) {
        console.log(`⚠️  Video ID ${videoId} not found in database`);
        continue;
      }

      console.log(`\n[Video ${videoId}] Processing: ${video.title || video.raw_name}`);

      // Detect if series or movie
      const episodeInfo = seriesParser.parseEpisodeInfo(video.raw_name, video.file_url);
      let tmdbData = null;
      let type = 'movie';

      if (episodeInfo) {
        // TV Series
        type = 'series';
        console.log(`   📺 Searching TV: "${episodeInfo.seriesName}"`);
        tmdbData = await tmdbService.searchTVShow(episodeInfo.seriesName, video.year);
      } else {
        // Movie
        console.log(`   🎬 Searching Movie: "${video.title}" ${video.year || ''}`);
        tmdbData = await tmdbService.searchMovie(video.title, video.year);
      }

      if (tmdbData && tmdbData.poster_path) {
        console.log(`   ✓ Found: ${tmdbData.title || tmdbData.name} (TMDB ID: ${tmdbData.id})`);

        // Download and save poster
        const posterResult = await tmdbService.downloadAndSavePoster(tmdbData, video.id, type);

        if (posterResult) {
          // Update database
          await db.updateVideoPoster(video.id, {
            tmdb_id: tmdbData.id,
            local_poster_path: posterResult.localPath,
            poster_status: 'downloaded'
          });

          downloaded++;
          console.log(`   ✓ Downloaded: ${posterResult.localPath}`);
        } else {
          failed++;
          console.log(`   ✗ Download failed`);

          await db.updateVideoPoster(video.id, {
            tmdb_id: tmdbData.id,
            local_poster_path: null,
            poster_status: 'failed'
          });
        }
      } else {
        notFound++;
        console.log(`   ✗ No TMDB match found`);

        await db.updateVideoPoster(video.id, {
          tmdb_id: null,
          local_poster_path: null,
          poster_status: 'unavailable'
        });
      }

    } catch (error) {
      console.error(`   ❌ Error processing video ${videoId}:`, error.message);
      failed++;
    }
  }

  console.log();
  console.log('='.repeat(80));
  console.log('✅ Manual Download Complete!');
  console.log('='.repeat(80));
  console.log(`   Downloaded: ${downloaded}`);
  console.log(`   Failed: ${failed}`);
  console.log(`   Not Found: ${notFound}`);
  console.log();
}

/**
 * Download posters for videos matching criteria
 * @param {Object} criteria - Search criteria
 * @param {string} criteria.domain - Filter by domain
 * @param {string} criteria.year - Filter by year
 * @param {number} criteria.limit - Max videos to process
 */
async function downloadPostersByCriteria(criteria = {}) {
  console.log('🎬 Manual Poster Download by Criteria');
  console.log('='.repeat(80));
  console.log('Criteria:', JSON.stringify(criteria, null, 2));
  console.log();

  // Get videos matching criteria
  const allVideos = await db.getVideos({ limit: 10000 });
  let videos = allVideos;

  // Apply filters
  if (criteria.domain) {
    videos = videos.filter(v => v.domain === criteria.domain);
  }
  if (criteria.year) {
    videos = videos.filter(v => v.year === criteria.year);
  }
  if (criteria.limit) {
    videos = videos.slice(0, criteria.limit);
  }

  // Filter to only videos without posters
  videos = videos.filter(v =>
    !v.local_poster_path &&
    v.poster_status !== 'failed' &&
    v.poster_status !== 'unavailable'
  );

  console.log(`Found ${videos.length} videos matching criteria without posters`);
  console.log();

  if (videos.length === 0) {
    console.log('✅ No videos to process!');
    return;
  }

  // Download posters
  const videoIds = videos.map(v => v.id);
  await downloadPostersForVideos(videoIds);
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log(`
Usage:
  # Download for specific video IDs
  node download-posters-manual.js 1 2 3 4 5

  # Download for videos from specific domain
  node download-posters-manual.js --domain example.com

  # Download for videos from specific year
  node download-posters-manual.js --year 2020

  # Download with limit
  node download-posters-manual.js --limit 10

  # Combine criteria
  node download-posters-manual.js --domain example.com --year 2020 --limit 5

Examples:
  node download-posters-manual.js 1 5 10 15
  node download-posters-manual.js --domain ftp.example.com --limit 20
  node download-posters-manual.js --year 2024
`);
    process.exit(0);
  }

  // Parse arguments
  if (args[0].startsWith('--')) {
    // Criteria-based download
    const criteria = {};
    for (let i = 0; i < args.length; i += 2) {
      const key = args[i].replace('--', '');
      const value = args[i + 1];

      if (key === 'limit') {
        criteria[key] = parseInt(value);
      } else {
        criteria[key] = value;
      }
    }

    await downloadPostersByCriteria(criteria);
  } else {
    // Video ID-based download
    const videoIds = args.map(id => parseInt(id)).filter(id => !isNaN(id));

    if (videoIds.length === 0) {
      console.error('❌ No valid video IDs provided');
      process.exit(1);
    }

    await downloadPostersForVideos(videoIds);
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

module.exports = { downloadPostersForVideos, downloadPostersByCriteria };

#!/usr/bin/env node

require('dotenv').config({ override: true });
const fs = require('fs');
const path = require('path');
const db = require('./services/database');
const tmdbService = require('./services/tmdbService');
const SeriesParser = require('./services/seriesParser');

// Create seriesParser instance
const seriesParser = new SeriesParser();

/**
 * Download and save TMDB posters for all videos without local posters
 */
async function downloadPosters() {
  try {
    console.log('🎬 TMDB Poster Download & Storage');
    console.log('='.repeat(80));
    console.log();

    // Check TMDB connection
    console.log('🔗 Testing TMDB API connection...');
    const connected = await tmdbService.testConnection();
    if (!connected) {
      console.error('❌ TMDB API connection failed. Check your API key in .env');
      process.exit(1);
    }
    console.log('   ✓ TMDB API connected');
    console.log();

    // Get all videos without posters
    console.log('📋 Fetching videos without local posters...');
    const videos = await db.getVideosWithoutPosters(1000);

    console.log(`Found ${videos.length} videos without local posters`);
    console.log();

    if (videos.length === 0) {
      console.log('✅ All videos already have local posters!');
      return;
    }

    console.log('⚠️  This will:');
    console.log('   • Search TMDB for each video (rate limit: 40 requests/10 sec)');
    console.log('   • Download posters to public/posters/ directory');
    console.log('   • Update database with local poster paths');
    console.log();
    console.log('   Press Ctrl+C to cancel, or wait 5 seconds to continue...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    console.log();
    console.log('🔍 Downloading posters from TMDB...');
    console.log('='.repeat(80));

    let processed = 0;
    let downloaded = 0;
    let failed = 0;
    let notFound = 0;

    for (const video of videos) {
      processed++;

      // Detect if video is series or movie
      const episodeInfo = seriesParser.parseEpisodeInfo(
        video.raw_name,
        null,
        video.file_url
      );

      let tmdbData = null;
      let type = 'movie';

      if (episodeInfo) {
        // TV Series - extract clean name from title field first, fallback to path-based extraction
        type = 'series';
        const seriesName = seriesParser.extractSeriesNameFromTitle(video.title) || episodeInfo.seriesName;
        console.log(`[${processed}/${videos.length}] 📺 Searching TV: "${seriesName}"`);
        tmdbData = await tmdbService.searchTVShow(seriesName, video.year);
      } else {
        // Movie
        console.log(`[${processed}/${videos.length}] 🎬 Searching Movie: "${video.title}" ${video.year || ''}`);
        tmdbData = await tmdbService.searchMovie(video.title, video.year);
      }

      if (tmdbData && tmdbData.poster_path) {
        console.log(`   ✓ Found: ${tmdbData.title || tmdbData.name} (TMDB ID: ${tmdbData.id})`);

        // Download and save poster
        const posterResult = await tmdbService.downloadAndSavePoster(tmdbData, video.id, type);

        if (posterResult) {
          // Verify file actually exists before updating database
          const fullPath = path.join(__dirname, 'public', posterResult.localPath);

          if (!fs.existsSync(fullPath)) {
            failed++;
            console.log(`   ✗ File verification failed: ${posterResult.localPath}`);

            // Mark as failed in database
            await db.updateVideoPoster(video.id, {
              tmdb_id: tmdbData.id,
              tmdb_poster_path: tmdbData.poster_path, // Save for fallback even if download failed
              local_poster_path: null,
              poster_status: 'failed'
            });
          } else {
            // File verified, now update database
            const dbSuccess = await db.updateVideoPoster(video.id, {
              tmdb_id: tmdbData.id,
              tmdb_poster_path: tmdbData.poster_path, // Store TMDB path for fallback
              local_poster_path: posterResult.localPath,
              poster_status: 'downloaded'
            });

            if (dbSuccess) {
              downloaded++;
              console.log(`   ✓ Downloaded: ${posterResult.localPath}`);
            } else {
              failed++;
              console.log(`   ✗ Database update failed for: ${posterResult.localPath}`);
            }
          }
        } else {
          failed++;
          console.log(`   ✗ Download failed`);

          // Mark as failed in database
          await db.updateVideoPoster(video.id, {
            tmdb_id: tmdbData.id,
            tmdb_poster_path: tmdbData.poster_path, // Save for fallback even if download failed
            local_poster_path: null,
            poster_status: 'failed'
          });
        }
      } else {
        notFound++;
        console.log(`   ✗ No TMDB match found`);

        // Mark as unavailable (prevents re-checking)
        await db.updateVideoPoster(video.id, {
          tmdb_id: null,
          local_poster_path: null,
          poster_status: 'unavailable'
        });
      }

      // Progress indicator
      if (processed % 10 === 0) {
        console.log();
        console.log(`📊 Progress: ${processed}/${videos.length} | Downloaded: ${downloaded} | Failed: ${failed} | Not Found: ${notFound}`);
        console.log();
      }
    }

    console.log();
    console.log('='.repeat(80));
    console.log('✅ POSTER DOWNLOAD COMPLETE!');
    console.log('='.repeat(80));
    console.log();
    console.log(`📊 Summary:`);
    console.log(`   Total processed: ${processed}`);
    console.log(`   Successfully downloaded: ${downloaded} (${Math.round((downloaded/processed)*100)}%)`);
    console.log(`   Download failed: ${failed}`);
    console.log(`   TMDB not found: ${notFound}`);
    console.log();
    console.log(`📁 Posters saved to:`);
    console.log(`   Movies: public/posters/movies/`);
    console.log(`   Series: public/posters/series/`);
    console.log();
    console.log('Next steps:');
    console.log('1. Check public/posters/ directory for downloaded images');
    console.log('2. Access posters via URL: http://localhost:3000/posters/movies/{videoId}_{tmdbId}.jpg');
    console.log('3. Update frontend to display local posters');
    console.log();

  } catch (error) {
    console.error();
    console.error('❌ Download failed:', error.message);
    console.error();
    process.exit(1);
  }
}

// Run download
if (require.main === module) {
  downloadPosters();
}

module.exports = { downloadPosters };

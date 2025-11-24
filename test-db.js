#!/usr/bin/env node
require('dotenv').config();

const db = require('./services/database');

console.log('Testing database connection...\n');
console.log('Configuration:');
console.log(`  DB_TYPE: ${process.env.DB_TYPE}`);
console.log(`  DB_HOST: ${process.env.DB_HOST}`);
console.log(`  DB_NAME: ${process.env.DB_NAME}`);
console.log(`  DB_USER: ${process.env.DB_USER}\n`);

// Initialize database
const success = db.initDatabase();

if (success) {
  console.log('✓ Database initialization started');

  // Wait a bit for MySQL connection to establish
  setTimeout(async () => {
    try {
      console.log('\nTesting database operations...\n');

      // Test 1: Create a crawl job
      console.log('Test 1: Creating crawl job...');
      const jobId = await db.createCrawlJob('http://test.com', 'http_crawl');
      console.log(`✓ Created job with ID: ${jobId}`);

      // Test 2: Save a video
      console.log('\nTest 2: Saving video...');
      const testVideo = {
        url: 'http://test.com/video.mp4',
        discoveredFrom: 'http://test.com',
        name: 'Test Video',
        rawName: 'test-video.mp4',
        year: '2025',
        format: 'MP4',
        size: 524288000,
        sizeFormatted: '500 MB',
        duration: 7200,
        durationHuman: '2h 0m 0s',
        probeMethod: 'ffprobe_url',
        bytesDownloaded: 0,
        meetsCriteria: true
      };
      await db.saveVideo(testVideo);
      console.log('✓ Saved test video');

      // Test 3: Get videos
      console.log('\nTest 3: Retrieving videos...');
      const videos = await db.getVideos({ limit: 5 });
      console.log(`✓ Retrieved ${videos.length} video(s)`);
      if (videos.length > 0) {
        console.log('  Latest video:', videos[0].name || videos[0].url);
      }

      // Test 4: Update job
      console.log('\nTest 4: Updating job status...');
      await db.updateCrawlJob(jobId, {
        status: 'completed',
        pagesProcessed: 1,
        videosFound: 1
      });
      console.log('✓ Updated job status');

      // Test 5: Get history
      console.log('\nTest 5: Getting crawl history...');
      const history = await db.getCrawlHistory(5);
      console.log(`✓ Retrieved ${history.length} job(s) from history`);

      console.log('\n' + '='.repeat(50));
      console.log('✓ All database tests passed successfully!');
      console.log('='.repeat(50));

      process.exit(0);
    } catch (error) {
      console.error('\n✗ Test failed:', error.message);
      console.error('Stack:', error.stack);
      process.exit(1);
    }
  }, 2000); // Wait 2 seconds for MySQL to connect
} else {
  console.error('✗ Database initialization failed');
  process.exit(1);
}

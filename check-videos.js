#!/usr/bin/env node

require('dotenv').config();
const db = require('./services/database');

(async () => {
  try {
    const videos = await db.getVideos({ limit: 20 });
    console.log('Total videos:', videos.length);
    console.log('');

    if (videos.length === 0) {
      console.log('❌ No videos in database yet.');
      console.log('');
      console.log('To get videos:');
      console.log('1. Start the server: npm start');
      console.log('2. Run a crawl via the API or web interface');
      return;
    }

    console.log('📊 Sample videos:');
    console.log('-'.repeat(80));
    videos.slice(0, 5).forEach((v, i) => {
      console.log(`${i+1}. ${v.title || v.raw_name}`);
      console.log(`   Poster status: ${v.poster_status || 'pending'}`);
      console.log(`   Local path: ${v.local_poster_path || 'none'}`);
      console.log('');
    });

    const noPosterStatus = videos.filter(v => !v.poster_status || v.poster_status === 'pending').length;
    const downloaded = videos.filter(v => v.poster_status === 'downloaded').length;
    const failed = videos.filter(v => v.poster_status === 'failed').length;
    const unavailable = videos.filter(v => v.poster_status === 'unavailable').length;

    console.log('📈 Poster Status Summary:');
    console.log('-'.repeat(80));
    console.log(`  Pending:     ${noPosterStatus}`);
    console.log(`  Downloaded:  ${downloaded}`);
    console.log(`  Failed:      ${failed}`);
    console.log(`  Unavailable: ${unavailable}`);
    console.log('');

    if (noPosterStatus > 0) {
      console.log('💡 To download posters for pending videos:');
      console.log('   npm run posters:download');
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
  process.exit(0);
})();

#!/usr/bin/env node

/**
 * Test the db.getVideosWithoutPosters() function directly
 */

require('dotenv').config();
const db = require('./services/database');

async function test() {
  console.log('Testing db.getVideosWithoutPosters() function...\n');

  // Initialize database first
  db.initDatabase();

  // Wait a bit for async initialization
  await new Promise(resolve => setTimeout(resolve, 1000));

  const videos = await db.getVideosWithoutPosters(10);

  console.log(`Result: ${videos.length} videos`);
  console.log('='.repeat(80));

  if (videos.length > 0) {
    videos.forEach((v, i) => {
      console.log(`\n${i + 1}. ID: ${v.id}`);
      console.log(`   Title: ${v.title || 'NULL'}`);
      console.log(`   Raw: ${v.raw_name || 'NULL'}`);
      console.log(`   Year: ${v.year || 'NULL'}`);
      console.log(`   File URL: ${v.file_url ? v.file_url.substring(0, 50) + '...' : 'NULL'}`);
    });
  } else {
    console.log('\n⚠️  No videos returned!');
  }

  process.exit(0);
}

test().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});

#!/usr/bin/env node

/**
 * Test Poster Download API
 * Tests the /api/posters/retry-failed endpoint
 */

require('dotenv').config({ override: true });
const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';

async function testPosterAPI() {
  console.log('🧪 Testing Poster Download API');
  console.log('='.repeat(80));
  console.log(`API Base URL: ${BASE_URL}`);
  console.log();

  try {
    // Test 1: Health check
    console.log('1️⃣ Testing health endpoint...');
    const healthResponse = await axios.get(`${BASE_URL}/api/health`);
    console.log(`   ✓ Server is running`);
    console.log(`   Database: ${healthResponse.data.database}`);
    console.log();

    // Test 2: Get videos without posters
    console.log('2️⃣ Checking videos without posters...');
    const videosResponse = await axios.get(`${BASE_URL}/api/videos?limit=10`);
    const totalVideos = videosResponse.data.totalCount || 0;
    console.log(`   ✓ Total videos in database: ${totalVideos}`);
    console.log();

    // Test 3: Retry failed posters (without retrying unavailable)
    console.log('3️⃣ Testing poster retry API (failed only)...');
    const retryResponse = await axios.post(`${BASE_URL}/api/posters/retry-failed`, {
      retryUnavailable: false
    });

    console.log(`   ✓ API Response:`);
    console.log(`      Success: ${retryResponse.data.success}`);
    console.log(`      Message: ${retryResponse.data.message}`);
    console.log(`      Count: ${retryResponse.data.count || 0}`);
    console.log(`      Retrying Unavailable: ${retryResponse.data.retryingUnavailable}`);
    console.log();

    // Test 4: Optional - Test with retryUnavailable=true
    const args = process.argv.slice(2);
    if (args.includes('--retry-unavailable')) {
      console.log('4️⃣ Testing poster retry API (including unavailable)...');
      const retryAllResponse = await axios.post(`${BASE_URL}/api/posters/retry-failed`, {
        retryUnavailable: true
      });

      console.log(`   ✓ API Response:`);
      console.log(`      Success: ${retryAllResponse.data.success}`);
      console.log(`      Message: ${retryAllResponse.data.message}`);
      console.log(`      Count: ${retryAllResponse.data.count || 0}`);
      console.log(`      Retrying Unavailable: ${retryAllResponse.data.retryingUnavailable}`);
      console.log();
    }

    console.log('='.repeat(80));
    console.log('✅ All API tests passed!');
    console.log('='.repeat(80));
    console.log();
    console.log('💡 Tip: Check server logs to see poster download progress');
    console.log('💡 Monitor posters at: public/posters/movies/ and public/posters/series/');
    console.log();

    if (!args.includes('--retry-unavailable')) {
      console.log('⚠️  Add --retry-unavailable flag to also retry unavailable posters');
      console.log('   Example: npm run posters:test -- --retry-unavailable');
      console.log();
    }

  } catch (error) {
    console.error();
    console.error('❌ API Test Failed!');
    console.error('='.repeat(80));

    if (error.code === 'ECONNREFUSED') {
      console.error('   ✗ Cannot connect to server');
      console.error('   Make sure the server is running: npm start');
    } else if (error.response) {
      console.error(`   ✗ API Error: ${error.response.status}`);
      console.error(`   Message: ${error.response.data.error || error.message}`);
    } else {
      console.error(`   ✗ Error: ${error.message}`);
    }

    console.error();
    process.exit(1);
  }
}

// Show usage if --help is provided
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
Usage:
  npm run posters:test                  # Test poster API (retry failed only)
  npm run posters:test -- --retry-unavailable  # Also retry unavailable posters

Options:
  --retry-unavailable   Also retry posters marked as unavailable
  --help, -h           Show this help message

Environment Variables:
  API_BASE_URL         Base URL for API (default: http://localhost:3000)

Examples:
  npm run posters:test
  npm run posters:test -- --retry-unavailable
  API_BASE_URL=http://localhost:4000 npm run posters:test
`);
  process.exit(0);
}

// Run test
testPosterAPI();

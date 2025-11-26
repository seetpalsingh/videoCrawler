const { EventSource } = require('eventsource');
const fetch = require('node-fetch');

console.log('Testing crawl functionality...\n');

// Test URL - using a simple HTTP server with videos
const testUrl = 'https://sample-videos.com/';
const maxPages = 5;

let crawlerId = null;
let videosFound = 0;
let pagesScanned = 0;
let connectionEstablished = false;

console.log(`Starting crawl: ${testUrl}`);
console.log(`Max pages: ${maxPages}\n`);

const eventSourceUrl = `http://localhost:3000/api/crawl/stream?url=${encodeURIComponent(testUrl)}&maxPages=${maxPages}&enableProbing=false`;
const eventSource = new EventSource(eventSourceUrl);

// Track connection
eventSource.onopen = () => {
  connectionEstablished = true;
  console.log('✅ SSE Connection established successfully');
};

eventSource.onerror = (error) => {
  if (!connectionEstablished) {
    console.error('❌ Failed to establish SSE connection');
    console.error('Error:', error);
  } else {
    console.log('\n🔌 Connection closed');
  }
  eventSource.close();
  process.exit(connectionEstablished ? 0 : 1);
};

// Handle crawl_started event
eventSource.addEventListener('crawl_started', (event) => {
  const data = JSON.parse(event.data);
  crawlerId = data.crawlerId;
  console.log(`✅ Crawl started with ID: ${crawlerId}\n`);

  // Test stop functionality after 10 seconds
  setTimeout(async () => {
    console.log('\n⏹️  Testing stop functionality...');
    try {
      const response = await fetch('http://localhost:3000/api/crawl/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ crawlerId })
      });
      const result = await response.json();
      console.log('Stop request sent:', result);
    } catch (error) {
      console.error('Error sending stop request:', error.message);
    }
  }, 10000);
});

// Handle progress events
eventSource.addEventListener('progress', (event) => {
  const data = JSON.parse(event.data);
  pagesScanned = data.pagesScanned;
  process.stdout.write(`\r📊 Progress: ${data.pagesScanned}/${data.maxPages} pages | URL: ${data.currentUrl.substring(0, 50)}...`);
});

// Handle video_found events
eventSource.addEventListener('video_found', (event) => {
  const data = JSON.parse(event.data);
  videosFound++;
  console.log(`\n🎬 Video found (#${videosFound}): ${data.title || data.rawName}`);
  console.log(`   URL: ${data.url}`);
  console.log(`   Size: ${data.sizeReadable || 'Unknown'}`);
});

// Handle completion
eventSource.addEventListener('complete', (event) => {
  const data = JSON.parse(event.data);
  console.log('\n\n✅ Crawl completed successfully!');
  console.log(`   Pages scanned: ${data.pagesScanned}`);
  console.log(`   Videos found: ${data.videosFound}`);
  eventSource.close();
  process.exit(0);
});

// Handle errors
eventSource.addEventListener('error', (event) => {
  const data = JSON.parse(event.data);
  console.error('\n❌ Crawl error:', data.error);
  eventSource.close();
  process.exit(1);
});

// Handle time prompt
eventSource.addEventListener('time_prompt', (event) => {
  const data = JSON.parse(event.data);
  console.log(`\n⏰ Time prompt: ${data.minutesElapsed} minutes elapsed`);
  console.log('Auto-continuing...');

  // Respond to continue
  fetch('http://localhost:3000/api/crawl/respond', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ crawlerId: data.crawlerId, shouldContinue: true })
  }).catch(err => console.error('Error responding to time prompt:', err));
});

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\n\n🛑 Test interrupted by user');
  if (crawlerId) {
    fetch('http://localhost:3000/api/crawl/stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crawlerId })
    }).then(() => {
      eventSource.close();
      process.exit(0);
    });
  } else {
    eventSource.close();
    process.exit(0);
  }
});

console.log('Connecting to server...');

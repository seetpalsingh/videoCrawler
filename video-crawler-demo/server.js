const express = require('express');
const cors = require('cors');
const path = require('path');
const FTPCrawler = require('./services/ftpCrawler');
const HTTPCrawler = require('./services/httpCrawler');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Store crawl results in memory (for demo purposes)
let crawlHistory = [];

/**
 * POST /api/crawl
 * Crawl a URL (FTP or HTTP) for video files
 */
app.post('/api/crawl', async (req, res) => {
  try {
    const { ftpUrl, maxPages = 5 } = req.body;

    // Validate input
    if (!ftpUrl) {
      return res.status(400).json({
        success: false,
        error: 'URL is required'
      });
    }

    // Detect protocol and use appropriate crawler
    const url = ftpUrl.trim();
    let crawler;
    let crawlType;

    if (url.startsWith('ftp://')) {
      console.log(`Starting FTP crawl for: ${url}`);
      crawler = new FTPCrawler();
      crawlType = 'ftp';
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      console.log(`Starting HTTP crawl for: ${url}`);
      crawler = new HTTPCrawler();
      crawlType = 'http';
    } else {
      return res.status(400).json({
        success: false,
        error: 'URL must start with ftp://, http://, or https://'
      });
    }

    // Start crawling
    const result = await crawler.crawl(url, maxPages);

    // Store in history (limit to last 10 crawls)
    if (result.success) {
      crawlHistory.unshift({
        timestamp: new Date(),
        url: url,
        crawlType,
        ...result
      });
      crawlHistory = crawlHistory.slice(0, 10);
    }

    // Return results
    res.json(result);

  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/history
 * Get crawl history
 */
app.get('/api/history', (req, res) => {
  res.json({
    success: true,
    history: crawlHistory
  });
});

/**
 * GET /api/health
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'Server is running',
    timestamp: new Date()
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════╗
║   Video Crawler Demo Server          ║
╚═══════════════════════════════════════╝

Server running on: http://localhost:${PORT}
API endpoint: http://localhost:${PORT}/api/crawl

Supports: FTP and HTTP/HTTPS crawling
Ready to crawl!
  `);
});

module.exports = app;

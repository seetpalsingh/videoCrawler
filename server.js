require('dotenv').config({ override: true });

const express = require('express');
const cors = require('cors');
const path = require('path');
const FTPCrawler = require('./services/ftpCrawler');
const HTTPCrawler = require('./services/httpCrawler');
const SeriesParser = require('./services/seriesParser');
const db = require('./services/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// In-memory fallback when DB not available
let crawlHistory = [];
let dbEnabled = false;

// Track active crawlers for time prompt responses
const activeCrawlers = new Map();

// Track manual poster download state (for retry-failed API only)
const manualPosterDownloadState = {
  inProgress: false,
  startedAt: null,
  processedCount: 0,
  totalCount: 0
};

/**
 * Automatic Poster Download for Crawled Videos
 * Downloads posters for videos discovered during the crawl
 */
async function downloadPostersForCrawl(jobId) {
  // Check if auto-download is enabled
  if (process.env.POSTER_AUTO_DOWNLOAD !== 'true') {
    return;
  }

  const delay = parseInt(process.env.POSTER_AUTO_DOWNLOAD_DELAY) || 5000;
  const batchSize = parseInt(process.env.POSTER_BATCH_SIZE) || 100;

  console.log(`\n🎬 Auto-download posters will start in ${delay / 1000} seconds...`);

  // Wait for configured delay
  setTimeout(async () => {
    try {
      console.log('🎬 Starting automatic poster download...');

      const { downloadPosters } = require('./download-posters');

      // Get videos without posters (limited by batch size)
      const videos = await db.getVideosWithoutPosters(batchSize);

      if (videos.length === 0) {
        console.log('✅ No videos need poster downloads');
        return;
      }

      console.log(`📥 Downloading posters for ${videos.length} videos...`);

      // Run poster download
      await downloadPosters();

      console.log('✅ Automatic poster download complete!');
    } catch (error) {
      console.error('❌ Automatic poster download failed:', error.message);
    }
  }, delay);
}

/**
 * POST /api/crawl
 * Crawl a URL (FTP or HTTP) for video files
 * Set maxPages to 0 for unlimited crawling
 */
app.post('/api/crawl', async (req, res) => {
  try {
    const { ftpUrl, maxPages = parseInt(process.env.MAX_PAGES) || 10, enableProbing = false } = req.body;

    if (!ftpUrl) {
      return res.status(400).json({ success: false, error: 'URL is required' });
    }

    const url = ftpUrl.trim();
    let crawler;
    let crawlType;

    if (url.startsWith('ftp://')) {
      crawler = new FTPCrawler();
      crawlType = 'ftp';
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      crawler = new HTTPCrawler({ enableProbing });
      crawlType = 'http';
    } else {
      return res.status(400).json({
        success: false,
        error: 'URL must start with ftp://, http://, or https://',
      });
    }

    console.log(`Starting ${crawlType.toUpperCase()} crawl for: ${url}`);

    // Create job in database
    const jobId = await db.createCrawlJob(url, `${crawlType}_crawl`);

    // Initialize series parser for real-time processing
    const seriesParser = new SeriesParser();
    let moviesCount = 0;
    let episodesCount = 0;

    // Real-time callback: Save each video immediately as it's found
    const onVideoFound = async (video) => {
      if (!dbEnabled || !video.url) return; // Skip if no DB or incomplete data

      try {
        const videoWithFormat = {
          ...video,
          format: video.rawName ? video.rawName.split('.').pop().toUpperCase() : '',
        };

        // Check if this is a series episode
        const episodeInfo = seriesParser.parseEpisodeInfo(
          videoWithFormat.rawName || '',
          videoWithFormat.path || '',
          videoWithFormat.url || ''
        );

        if (episodeInfo) {
          // This is a series episode - save to video_episodes
          let series = await db.findSeries(episodeInfo.seriesName);

          if (!series) {
            const seriesId = await db.createSeries({
              series_name: episodeInfo.seriesName,
              series_slug: seriesParser.slugify(episodeInfo.seriesName)
            });

            if (seriesId) {
              series = await db.findSeries(episodeInfo.seriesName);
            }
          }

          if (series) {
            await db.createEpisode({
              series_id: series.id,
              video_id: null,
              season_number: episodeInfo.season,
              episode_number: episodeInfo.episode,
              episode_title: videoWithFormat.name || videoWithFormat.rawName,
              detected_pattern: episodeInfo.pattern,
              url: videoWithFormat.url,
              raw_name: videoWithFormat.rawName,
              size_formatted: videoWithFormat.sizeFormatted,
              duration_seconds: videoWithFormat.duration,
              duration_human: videoWithFormat.durationHuman,
              language_code: videoWithFormat.languageCode,
              languages: videoWithFormat.languages,
              has_subtitles: videoWithFormat.hasSubtitles
            });

            await db.updateSeriesCounts(series.id);
            episodesCount++;
            console.log(`✓ Series: ${episodeInfo.seriesName} S${episodeInfo.season}E${episodeInfo.episode}`);
          }
        } else {
          // This is a standalone movie - save to discovered_videos
          await db.saveVideo(videoWithFormat);
          moviesCount++;
          console.log(`✓ Movie: ${videoWithFormat.name || videoWithFormat.rawName}`);
        }
      } catch (error) {
        console.error('Error saving video:', error.message);
      }
    };

    // Start crawling with real-time callback
    const result = await crawler.crawl(url, maxPages, { onVideoFound });

    if (result.success) {
      console.log(`\nCrawl complete: ${moviesCount} movies, ${episodesCount} episodes`);

      // Update job status
      await db.updateCrawlJob(jobId, {
        status: 'completed',
        pagesProcessed: result.pagesScanned,
        videosFound: result.videosFound,
      });

      // In-memory fallback
      crawlHistory.unshift({
        timestamp: new Date(),
        url,
        crawlType,
        ...result,
      });
      crawlHistory = crawlHistory.slice(0, 10);

      // Trigger automatic poster download
      downloadPostersForCrawl(jobId);
    } else {
      await db.updateCrawlJob(jobId, { status: 'failed' });
    }

    res.json(result);
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

/**
 * GET /api/crawl/stream
 * Stream crawl progress in real-time using Server-Sent Events (SSE)
 */
app.get('/api/crawl/stream', async (req, res) => {
  const { url, maxPages = parseInt(process.env.MAX_PAGES) || 10, enableProbing = 'false' } = req.query;

  if (!url) {
    return res.status(400).json({ success: false, error: 'URL parameter is required' });
  }

  const urlTrimmed = url.trim();
  const maxPagesInt = parseInt(maxPages);
  const enableProbingBool = enableProbing === 'true';

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

  // Flush headers immediately to establish connection
  res.flushHeaders();

  // Helper to send SSE event
  const sendEvent = (eventType, data) => {
    try {
      res.write(`event: ${eventType}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (error) {
      console.error('Error sending SSE event:', error.message);
    }
  };

  try {
    let crawler;
    let crawlType;

    if (urlTrimmed.startsWith('ftp://')) {
      crawler = new FTPCrawler();
      crawlType = 'ftp';
    } else if (urlTrimmed.startsWith('http://') || urlTrimmed.startsWith('https://')) {
      crawler = new HTTPCrawler({ enableProbing: enableProbingBool });
      crawlType = 'http';
    } else {
      sendEvent('error', { error: 'URL must start with ftp://, http://, or https://' });
      res.end();
      return;
    }

    console.log(`Starting ${crawlType.toUpperCase()} stream crawl for: ${urlTrimmed}`);

    // Create job in database
    let jobId;
    try {
      jobId = await db.createCrawlJob(urlTrimmed, `${crawlType}_crawl_stream`);
    } catch (error) {
      console.error('Error creating crawl job:', error);
      sendEvent('error', { error: 'Failed to create crawl job: ' + error.message });
      res.end();
      return;
    }

    // Callback for progress updates
    const onProgress = (data) => {
      sendEvent('progress', data);
    };

    // Callback for video found
    const onVideoFound = async (video) => {
      sendEvent('video_found', video);

      // Save to database immediately
      if (dbEnabled) {
        const videoWithFormat = {
          ...video,
          format: video.rawName ? video.rawName.split('.').pop().toUpperCase() : '',
        };
        await db.saveVideos([videoWithFormat]);

        // Process series detection in real-time
        try {
          const seriesParser = new SeriesParser();
          const allVideos = await db.getVideos({ limit: 1000, offset: 0 });
          const savedVideo = allVideos.find((v) => v.url === video.url);
          if (savedVideo) {
            await seriesParser.processVideo(savedVideo);
          }
        } catch (error) {
          console.error('Error processing series for video:', error.message);
        }
      }
    };

    // Generate unique crawler ID for this session
    const crawlerId = `crawl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Initialize crawler entry in active crawlers map
    activeCrawlers.set(crawlerId, { stopRequested: false });

    // Detect client disconnection and stop crawling
    req.on('close', () => {
      console.log(`Client disconnected for crawler: ${crawlerId}`);
      const crawler = activeCrawlers.get(crawlerId);
      if (crawler) {
        crawler.stopRequested = true;
        console.log('Setting stop flag due to client disconnection');

        // Trigger poster download for interrupted crawl
        downloadPostersForCrawl(jobId);
      }
    });

    // Send crawlerId to client so it can request stop
    sendEvent('crawl_started', { crawlerId });

    // Callback to check if stop was requested
    const checkStopRequested = () => {
      const crawler = activeCrawlers.get(crawlerId);
      return crawler ? crawler.stopRequested : false;
    };

    // Callback for time interval prompt
    const onTimePrompt = async (minutesElapsed) => {
      return new Promise((resolve) => {
        // Send prompt event to client
        sendEvent('time_prompt', { minutesElapsed, crawlerId });

        // Update crawler entry with resolver
        const crawler = activeCrawlers.get(crawlerId) || {};
        crawler.resolve = resolve;
        activeCrawlers.set(crawlerId, crawler);

        // Auto-continue after 5 minutes if no response (safety timeout)
        setTimeout(() => {
          if (activeCrawlers.has(crawlerId)) {
            console.log('No response to time prompt, auto-continuing...');
            activeCrawlers.delete(crawlerId);
            resolve(true);
          }
        }, 5 * 60 * 1000);
      });
    };

    // Start crawling with callbacks
    const result = await crawler.crawl(urlTrimmed, maxPagesInt, { onProgress, onVideoFound, onTimePrompt, checkStopRequested });

    // Clean up crawler from active list
    activeCrawlers.delete(crawlerId);

    if (result.success) {
      // Videos are already saved in real-time via onVideoFound callback
      // No need for batch save here

      // Update job status
      await db.updateCrawlJob(jobId, {
        status: 'completed',
        pagesProcessed: result.pagesScanned,
        videosFound: result.videosFound,
      });

      // Send completion event
      sendEvent('complete', {
        pagesScanned: result.pagesScanned,
        videosFound: result.videosFound,
        crawledPagesLoaded: result.crawledPagesLoaded || 0,
      });

      // Trigger automatic poster download
      downloadPostersForCrawl(jobId);
    } else {
      await db.updateCrawlJob(jobId, { status: 'failed' });
      sendEvent('error', { error: result.error || 'Crawl failed' });
    }
  } catch (error) {
    console.error('Stream crawl error:', error);
    sendEvent('error', { error: error.message || 'Internal server error' });
  } finally {
    res.end();
  }
});

/**
 * GET /api/videos
 * Get discovered videos from database with optional filters
 * Query parameters:
 *   - limit: Number of videos per page (default: 500)
 *   - offset: Offset for pagination (default: 0)
 *   - search: Text search in title/rawName
 *   - contentType: 'movie', 'series', or 'all' (default: 'all')
 *   - formats: Comma-separated file formats (e.g., 'mp4,mkv')
 *   - yearMin, yearMax: Year range
 *   - durationMin, durationMax: Duration range in seconds
 *   - sizeMin, sizeMax: File size range in bytes
 *   - languages: Comma-separated language codes
 *   - hasSubtitles: 'true' or 'false'
 *   - meetsCriteria: 'true' or 'false'
 *   - sortBy: 'newest', 'oldest', 'title', 'size', 'duration' (default: 'newest')
 */
app.get('/api/videos', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 500;
    const offset = parseInt(req.query.offset) || 0;

    // Parse filter parameters
    const filters = {};

    if (req.query.search) {
      filters.search = req.query.search.trim();
    }

    if (req.query.contentType && req.query.contentType !== 'all') {
      filters.contentType = req.query.contentType;
    }

    if (req.query.formats) {
      filters.formats = req.query.formats.split(',').map(f => f.trim().toLowerCase());
    }

    if (req.query.yearMin) {
      filters.yearMin = parseInt(req.query.yearMin);
    }

    if (req.query.yearMax) {
      filters.yearMax = parseInt(req.query.yearMax);
    }

    if (req.query.durationMin) {
      filters.durationMin = parseFloat(req.query.durationMin);
    }

    if (req.query.durationMax) {
      filters.durationMax = parseFloat(req.query.durationMax);
    }

    if (req.query.sizeMin) {
      filters.sizeMin = parseInt(req.query.sizeMin);
    }

    if (req.query.sizeMax) {
      filters.sizeMax = parseInt(req.query.sizeMax);
    }

    if (req.query.languages) {
      filters.languages = req.query.languages.split(',').map(l => l.trim().toLowerCase());
    }

    if (req.query.hasSubtitles !== undefined) {
      filters.hasSubtitles = req.query.hasSubtitles === 'true';
    }

    if (req.query.meetsCriteria !== undefined) {
      filters.meetsCriteria = req.query.meetsCriteria === 'true';
    }

    if (req.query.sortBy) {
      filters.sortBy = req.query.sortBy;
    }

    if (dbEnabled) {
      const videos = await db.getVideos({ limit, offset, filters });
      const totalCount = await db.getTotalVideoCount({ filters });
      res.json({
        success: true,
        videos,
        totalCount,
        filteredCount: totalCount,
        source: 'database',
        appliedFilters: filters
      });
    } else {
      // Fallback to in-memory (no filtering support in memory mode)
      const allVideos = crawlHistory.flatMap((h) => h.videos || []);
      res.json({
        success: true,
        videos: allVideos.slice(offset, offset + limit),
        totalCount: allVideos.length,
        filteredCount: allVideos.length,
        source: 'memory',
      });
    }
  } catch (error) {
    console.error('Error in /api/videos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/history
 * Get crawl history
 */
app.get('/api/history', async (req, res) => {
  try {
    if (dbEnabled) {
      const history = await db.getCrawlHistory(10);
      res.json({ success: true, history, source: 'database' });
    } else {
      res.json({ success: true, history: crawlHistory, source: 'memory' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/crawl/respond
 * Respond to time interval prompt
 */
app.post('/api/crawl/respond', (req, res) => {
  try {
    const { crawlerId, continue: shouldContinue } = req.body;

    if (!crawlerId) {
      return res.status(400).json({ success: false, error: 'crawlerId is required' });
    }

    const crawler = activeCrawlers.get(crawlerId);
    if (!crawler) {
      return res.status(404).json({ success: false, error: 'Crawler not found or already finished' });
    }

    // Resolve the promise with user's decision
    crawler.resolve({ continue: shouldContinue === true });

    // Clean up
    activeCrawlers.delete(crawlerId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/crawl/stop
 * Stop an active crawl
 */
app.post('/api/crawl/stop', (req, res) => {
  try {
    const { crawlerId } = req.body;

    if (!crawlerId) {
      return res.status(400).json({ success: false, error: 'crawlerId is required' });
    }

    const crawler = activeCrawlers.get(crawlerId);
    if (crawler) {
      // Set stop flag
      crawler.stopRequested = true;
      console.log(`Stop requested for crawler: ${crawlerId}`);
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/sources
 * Add crawl source
 */
app.post('/api/sources', (req, res) => {
  try {
    const { url, priority = 0, depthLimit = 5 } = req.body;

    if (!url) {
      return res.status(400).json({ success: false, error: 'URL is required' });
    }

    if (dbEnabled) {
      const result = db.addSource(url, priority, depthLimit);
      res.json({ success: true, id: result });
    } else {
      res.json({ success: true, message: 'Database not available, source not saved' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/sources
 * Get crawl sources
 */
app.get('/api/sources', (req, res) => {
  try {
    if (dbEnabled) {
      const sources = db.getSources();
      res.json({ success: true, sources });
    } else {
      res.json({ success: true, sources: [], message: 'Database not available' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/library/series
 * Get all TV series
 */
app.get('/api/library/series', async (req, res) => {
  try {
    if (dbEnabled) {
      const series = await db.getAllSeries();
      res.json({ success: true, series });
    } else {
      res.json({ success: true, series: [], message: 'Database not available' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/library/series/:slug
 * Get series details with episodes grouped by season
 */
app.get('/api/library/series/:slug', async (req, res) => {
  try {
    if (!dbEnabled) {
      return res.status(503).json({ success: false, error: 'Database not available' });
    }

    const series = await db.getSeriesWithEpisodes(req.params.slug);
    if (!series) {
      return res.status(404).json({ success: false, error: 'Series not found' });
    }

    res.json({ success: true, series });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/posters/retry-failed
 * Manually retry downloading posters for failed or unavailable videos
 */
app.post('/api/posters/retry-failed', async (req, res) => {
  try {
    if (!dbEnabled) {
      return res.status(503).json({ success: false, error: 'Database not available' });
    }

    // Check if manual download is already in progress
    if (manualPosterDownloadState.inProgress) {
      return res.status(409).json({
        success: false,
        error: 'Poster download already in progress',
        startedAt: manualPosterDownloadState.startedAt
      });
    }

    const { retryUnavailable = false } = req.body;

    // Reset failed/unavailable videos to pending status for retry
    const resetCount = await db.resetPosterStatus(retryUnavailable);

    // Check if there are any videos without posters (including already pending ones)
    const videosWithoutPosters = await db.getVideosWithoutPosters(1000);
    const totalCount = videosWithoutPosters.length;

    if (totalCount === 0) {
      return res.json({
        success: true,
        message: 'All videos already have posters!',
        count: 0,
      });
    }

    // Set download state
    manualPosterDownloadState.inProgress = true;
    manualPosterDownloadState.startedAt = new Date();
    manualPosterDownloadState.totalCount = totalCount;
    manualPosterDownloadState.processedCount = 0;

    // Trigger poster download in background
    const { downloadPosters } = require('./download-posters');
    downloadPosters()
      .catch((err) => {
        console.error('Manual retry poster download failed:', err);
      })
      .finally(() => {
        // Clear state when download completes
        manualPosterDownloadState.inProgress = false;
        manualPosterDownloadState.startedAt = null;
        manualPosterDownloadState.processedCount = 0;
        manualPosterDownloadState.totalCount = 0;
      });

    res.json({
      success: true,
      message: `Retrying ${resetCount} failed posters in background`,
      count: resetCount,
      retryingUnavailable: retryUnavailable,
    });
  } catch (error) {
    console.error('Retry failed posters error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/posters/status
 * Get current manual poster download status
 */
app.get('/api/posters/status', (req, res) => {
  res.json({
    success: true,
    inProgress: manualPosterDownloadState.inProgress,
    startedAt: manualPosterDownloadState.startedAt,
    processedCount: manualPosterDownloadState.processedCount,
    totalCount: manualPosterDownloadState.totalCount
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
    database: dbEnabled ? 'connected' : 'not connected (using memory)',
    timestamp: new Date(),
  });
});

// Initialize and start server
function start() {
  // Initialize database (MySQL or SQLite)
  dbEnabled = db.initDatabase();

  const dbType = process.env.DB_TYPE || 'sqlite';
  const dbName =
    dbType === 'mysql' ? `MySQL (${process.env.DB_NAME}@${process.env.DB_HOST})` : 'SQLite (local)';

  app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════╗
║       Video Crawler Server            ║
╚═══════════════════════════════════════╝

Server: http://localhost:${PORT}
Database: ${dbEnabled ? dbName : 'Not connected (memory mode)'}
Environment: ${process.env.NODE_ENV || 'development'}

Ready to crawl!
    `);
  });
}

start();

module.exports = app;

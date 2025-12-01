const axios = require('axios');
const cheerio = require('cheerio');
const { URL } = require('url');
const crypto = require('crypto');
const { extractTitle, extractYear } = require('../utils/titleExtractor');
const Prober = require('./prober');
const LanguageDetector = require('./languageDetector');
const db = require('./database');

class HTTPCrawler {
  constructor(options = {}) {
    // Load video extensions from environment or use defaults
    const envExtensions = process.env.ALLOWED_VIDEO_EXTENSIONS;
    this.videoExtensions = envExtensions
      ? envExtensions.split(',').map(ext => ext.trim())
      : [
          '.mp4',
          '.mkv',
          '.avi',
          '.mov',
          '.webm',
          '.m4v',
          '.mpg',
          '.mpeg',
          '.ogv',
          '.flv',
          '.wmv',
        ];

    // Load file size limits from environment (in bytes)
    this.minFileSize = parseInt(process.env.MIN_FILE_SIZE) || 0; // Default: no minimum
    this.maxFileSize = parseInt(process.env.MAX_FILE_SIZE) || Infinity; // Default: no maximum
    this.imageExtensions = [
      '.jpg',
      '.jpeg',
      '.png',
      '.gif',
      '.bmp',
      '.webp',
      '.svg',
      '.ico',
      '.tiff',
      '.tif',
    ];
    this.visitedUrls = new Set();
    this.crawledPageHashes = new Set(); // Hashes of pages already crawled from DB
    this.foundVideos = [];
    this.foundImages = [];
    this.enableProbing = options.enableProbing || false;
    this.prober = this.enableProbing ? new Prober() : null;
    this.languageDetector = new LanguageDetector();
    this.startTime = null;
    this.lastCheckTime = null;
    this.checkInterval = 10 * 60 * 1000; // 10 minutes in milliseconds
    this.pauseRequested = false;
  }

  /**
   * Generate URL hash for deduplication
   */
  getUrlHash(url) {
    return crypto.createHash('sha256').update(url).digest('hex');
  }

  /**
   * Check if it's time to prompt user to continue
   */
  async checkTimeInterval(callbacks = {}) {
    const currentTime = Date.now();
    const elapsedSinceStart = currentTime - this.startTime;
    const elapsedSinceLastCheck = this.lastCheckTime ? currentTime - this.lastCheckTime : 0;

    // Check every 10 minutes
    if (elapsedSinceLastCheck >= this.checkInterval || (this.lastCheckTime === null && elapsedSinceStart >= this.checkInterval)) {
      this.lastCheckTime = currentTime;

      const minutesElapsed = Math.floor(elapsedSinceStart / 60000);
      console.log(`\n⏰ ${minutesElapsed} minutes elapsed. Pausing for user confirmation...`);

      // Send prompt event via callback (for web UI)
      if (callbacks.onTimePrompt) {
        const shouldContinue = await callbacks.onTimePrompt(minutesElapsed);
        if (!shouldContinue) {
          this.pauseRequested = true;
          console.log('User requested to stop crawling.');
        } else {
          console.log('Continuing crawl...');
        }
      }
    }
  }

  /**
   * Check if a filename is a video file
   */
  isVideoFile(url) {
    const lowerUrl = url.toLowerCase();
    return this.videoExtensions.some((ext) => lowerUrl.endsWith(ext));
  }

  /**
   * Check if a filename is an image file
   */
  isImageFile(url) {
    const lowerUrl = url.toLowerCase();
    return this.imageExtensions.some((ext) => lowerUrl.endsWith(ext));
  }

  /**
   * Format bytes to human-readable size
   */
  formatSize(bytes) {
    if (bytes === 0 || !bytes) return 'Unknown';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Clean and decode filename to make it human-readable
   */
  cleanFilename(filename) {
    try {
      // Decode URL encoding
      let cleaned = decodeURIComponent(filename);

      // Remove common encoding artifacts
      cleaned = cleaned.replace(/%20/g, ' ');

      // Remove brackets like [DDN] if present
      // cleaned = cleaned.replace(/\s*\[.*?\]\s*/g, ' ');

      // Clean up multiple spaces
      cleaned = cleaned.replace(/\s+/g, ' ').trim();

      return cleaned;
    } catch (error) {
      // If decoding fails, return original
      return filename;
    }
  }

  /**
   * Detect if filename matches series/episode patterns
   */
  detectSeriesPattern(filename) {
    const episodePatterns = [
      /S(\d+)E(\d+)/i,                                    // S01E01, S1E1
      /S(\d+)\s+E(\d+)/i,                                 // S01 E16, S1 E5 (with space)
      /(\d+)x(\d+)/i,                                     // 1x01, 01x01
      /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i,      // Season 1 Episode 1
      /[\s._-]E(\d{1,3})[\s._-]/i,                       // E01, E1 (with boundaries)
      /[\s._-]Ep\.?(\d{1,3})[\s._-]/i,                   // Ep01, Ep.01 (with boundaries)
      /[\s._-]Part[\s.]?(\d+)[\s._-]/i,                  // Part 1 (with boundaries)
      /[\s._-]Episode[\s.]?(\d+)[\s._-]/i,               // Episode 1 (with boundaries)
    ];

    return episodePatterns.some(pattern => pattern.test(filename));
  }

  /**
   * Extract video links from HTML page
   */
  extractVideoLinks(html, baseUrl) {
    const $ = cheerio.load(html);
    const links = new Set();

    // Extract from various HTML elements
    $('a[href], video[src], source[src], link[href]').each((_, element) => {
      const href = $(element).attr('href') || $(element).attr('src');

      if (href) {
        try {
          // Resolve relative URLs
          const absoluteUrl = new URL(href, baseUrl).href;
          links.add(absoluteUrl);
        } catch (error) {
          // Ignore invalid URLs
        }
      }
    });

    return Array.from(links);
  }

  /**
   * Check if URL should be crawled (same domain and within base path)
   */
  shouldCrawl(url, baseDomain, basePath) {
    try {
      const urlObj = new URL(url);
      // Must be same domain
      if (urlObj.hostname !== baseDomain) {
        return false;
      }

      // Normalize both paths - remove trailing slashes for comparison
      const normalizedBasePath = basePath.replace(/\/+$/, '') || '/';
      const normalizedUrlPath = urlObj.pathname.replace(/\/+$/, '') || '/';

      // URL must be exactly the base path OR start with basePath + '/'
      // This prevents /videos from matching /videos-other or parent paths
      if (normalizedUrlPath === normalizedBasePath) {
        return true;
      }

      // Special case: if basePath is root '/', allow all paths on same domain
      if (normalizedBasePath === '/') {
        return true;
      }

      // Must start with basePath followed by a slash (subpath)
      if (normalizedUrlPath.startsWith(normalizedBasePath + '/')) {
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Fetch page content
   */
  async fetchPage(url, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await axios.get(url, {
          timeout: 30000, // 30 seconds timeout
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          maxRedirects: 5,
        });

        return {
          success: true,
          data: response.data,
          contentType: response.headers['content-type'] || '',
        };
      } catch (error) {
        if (attempt < retries) {
          console.log(`Retry ${attempt + 1}/${retries} for ${url}`);
          await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1s before retry
          continue;
        }
        return {
          success: false,
          error: error.message,
        };
      }
    }
  }

  /**
   * Get file size via HEAD request
   */
  async getFileSize(url) {
    try {
      const response = await axios.head(url, {
        timeout: 5000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VideoCrawler/1.0)',
        },
      });

      const contentLength = response.headers['content-length'];
      return contentLength ? parseInt(contentLength) : null;
    } catch {
      return null;
    }
  }

  /**
   * Recursively crawl pages
   */
  async crawlPage(url, baseDomain, basePath, currentDepth, maxDepth, pagesScanned, callbacks = {}) {
    // Check if user requested stop from UI
    if (callbacks.checkStopRequested && callbacks.checkStopRequested()) {
      console.log('Crawl stopped by user request from UI.');
      this.pauseRequested = true;
      return;
    }

    // Check if user requested pause
    if (this.pauseRequested) {
      console.log('Crawl paused by user request.');
      return;
    }

    // Check time interval for continuation prompt
    await this.checkTimeInterval(callbacks);

    // Check limits (if maxDepth is 0 or negative, crawl unlimited)
    if (maxDepth > 0 && (currentDepth > maxDepth || pagesScanned.count >= maxDepth)) {
      return;
    }

    // Check if already visited in this session
    if (this.visitedUrls.has(url)) {
      return;
    }

    // Check if this page was already crawled (from database)
    const urlHash = this.getUrlHash(url);
    if (this.crawledPageHashes.has(urlHash)) {
      console.log(`Skipping already crawled page: ${url}`);
      return;
    }

    // Mark as visited in this session
    this.visitedUrls.add(url);
    pagesScanned.count++;

    const depthDisplay = maxDepth <= 0 ? 'unlimited' : maxDepth;
    console.log(`Crawling [${pagesScanned.count}/${depthDisplay}]: ${url}`);

    // Emit progress event
    if (callbacks.onProgress) {
      callbacks.onProgress({
        pagesScanned: pagesScanned.count,
        maxPages: maxDepth,
        currentUrl: url,
        currentDepth,
      });
    }

    // Fetch page
    const result = await this.fetchPage(url);

    if (!result.success) {
      console.error(`Failed to fetch ${url}: ${result.error}`);
      return;
    }

    // Check if it's HTML content
    const isHtml = result.contentType.includes('text/html');

    if (isHtml) {
      // Extract all links from the page
      const links = this.extractVideoLinks(result.data, url);
      let videosFoundOnThisPage = 0;

      for (const link of links) {
        // Check if user requested stop from UI (check inside loop)
        if (callbacks.checkStopRequested && callbacks.checkStopRequested()) {
          console.log('Crawl stopped by user request from UI (during link processing).');
          this.pauseRequested = true;
          return;
        }

        // Check if pause was requested
        if (this.pauseRequested) {
          console.log('Crawl paused (during link processing).');
          return;
        }

        // If it's a video file, add to results
        if (this.isVideoFile(link)) {
          videosFoundOnThisPage++;
          console.log(`Found video: ${link}`);

          // Extract and clean filename
          const rawFilename = link.split('/').pop();
          const decodedFilename = this.cleanFilename(rawFilename);
          const cleanTitle = extractTitle(decodedFilename);
          const year = extractYear(decodedFilename);

          // Detect if this is a series episode
          const isSeries = this.detectSeriesPattern(decodedFilename);

          // Detect language from filename and path
          const languageDetection = this.languageDetector.detect({
            filename: rawFilename,
            path: new URL(link).pathname,
            rawName: decodedFilename
          });

          let videoData = {
            name: cleanTitle,
            rawName: rawFilename,
            path: new URL(link).pathname,
            url: link,
            year: year,
            discoveredFrom: url,
            languageCode: this.languageDetector.getLanguageCode(languageDetection),
            languages: languageDetection.languages.length > 0
              ? JSON.stringify(languageDetection.languages)
              : null,
            hasSubtitles: languageDetection.hasSubtitles,
          };

          // If probing is enabled, get detailed info
          if (this.prober) {
            const probeResult = await this.prober.probe(link, isSeries);

            // For series: skip if > 1.5GB, for movies: skip if < 500MB or > 3GB
            if (probeResult.skipped) {
              console.log(`Skipped: ${probeResult.error} - ${link}`);
              continue;
            }

            videoData.size = probeResult.contentLength || null;
            videoData.sizeFormatted = probeResult.sizeFormatted || 'Unknown';
            videoData.duration = probeResult.duration || null;
            videoData.durationHuman = probeResult.durationHuman || null;
            videoData.probeMethod = probeResult.probeMethod || null;
            videoData.bytesDownloaded = probeResult.bytesDownloaded || 0;
            videoData.meetsCriteria = probeResult.meetsCriteria;
          } else {
            // Basic size check without probing
            const size = await this.getFileSize(link);
            videoData.size = size;
            videoData.sizeFormatted = this.formatSize(size);
          }

          // Check file size limits
          if (videoData.size && (videoData.size < this.minFileSize || videoData.size > this.maxFileSize)) {
            console.log(`⚠ Skipping ${link}: size ${videoData.sizeFormatted} outside limits (min: ${this.formatSize(this.minFileSize)}, max: ${this.formatSize(this.maxFileSize)})`);
            continue;
          }

          this.foundVideos.push(videoData);

          // Emit video_found event
          if (callbacks.onVideoFound) {
            callbacks.onVideoFound(videoData);
          }
        }
        // If it's a page on the same domain and within base path, crawl it
        // If maxDepth is 0 or negative (unlimited), always recurse. Otherwise check limits.
        else if (
          this.shouldCrawl(link, baseDomain, basePath) &&
          (maxDepth <= 0 || (currentDepth < maxDepth && pagesScanned.count < maxDepth))
        ) {
          await this.crawlPage(
            link,
            baseDomain,
            basePath,
            currentDepth + 1,
            maxDepth,
            pagesScanned,
            callbacks
          );
        }
      }

      // Mark this page as crawled by adding its hash to the set
      if (videosFoundOnThisPage > 0) {
        this.crawledPageHashes.add(urlHash);
      }
    }
  }

  /**
   * Main crawl function
   */
  async crawl(httpUrl, maxPages = 10, callbacks = {}) {
    try {
      // Reset state
      this.visitedUrls.clear();
      this.foundVideos = [];
      this.startTime = Date.now();
      this.lastCheckTime = null;
      this.pauseRequested = false;

      const urlObj = new URL(httpUrl);
      const baseDomain = urlObj.hostname;
      const basePath = urlObj.pathname;

      console.log(`Starting HTTP crawl: ${httpUrl}`);
      console.log(`Base domain: ${baseDomain}`);
      console.log(`Base path: ${basePath} (will not crawl parent folders)`);

      // Load previously crawled page hashes from database
      console.log('Loading previously crawled pages from database...');
      this.crawledPageHashes = await db.getCrawledPageHashes();
      const crawledPagesCount = this.crawledPageHashes.size;
      console.log(`Loaded ${crawledPagesCount} previously crawled pages`);

      const pagesScanned = { count: 0 };

      // Start crawling
      await this.crawlPage(httpUrl, baseDomain, basePath, 0, maxPages, pagesScanned, callbacks);

      return {
        success: true,
        pagesScanned: pagesScanned.count,
        videosFound: this.foundVideos.length,
        videos: this.foundVideos,
        crawledPagesLoaded: crawledPagesCount,
      };
    } catch (error) {
      console.error('HTTP Crawl Error:', error);
      return {
        success: false,
        error: error.message || 'Failed to crawl HTTP URL',
      };
    }
  }
}

module.exports = HTTPCrawler;

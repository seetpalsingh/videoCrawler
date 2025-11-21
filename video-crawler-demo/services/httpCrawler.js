const axios = require('axios');
const cheerio = require('cheerio');
const { URL } = require('url');
const { extractTitle, extractYear } = require('../utils/titleExtractor');

class HTTPCrawler {
  constructor() {
    this.videoExtensions = ['.mp4', '.mkv', '.avi', '.mov', '.webm', '.m4v', '.mpg', '.mpeg', '.ogv', '.flv', '.wmv'];
    this.imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff', '.tif'];
    this.visitedUrls = new Set();
    this.foundVideos = [];
    this.foundImages = [];
  }

  /**
   * Check if a filename is a video file
   */
  isVideoFile(url) {
    const lowerUrl = url.toLowerCase();
    return this.videoExtensions.some(ext => lowerUrl.endsWith(ext));
  }

  /**
   * Check if a filename is an image file
   */
  isImageFile(url) {
    const lowerUrl = url.toLowerCase();
    return this.imageExtensions.some(ext => lowerUrl.endsWith(ext));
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
   * Check if URL should be crawled (same domain)
   */
  shouldCrawl(url, baseDomain) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname === baseDomain;
    } catch {
      return false;
    }
  }

  /**
   * Fetch page content
   */
  async fetchPage(url) {
    try {
      const response = await axios.get(url, {
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VideoCrawler/1.0)',
        },
        maxRedirects: 5,
      });

      return {
        success: true,
        data: response.data,
        contentType: response.headers['content-type'] || '',
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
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
  async crawlPage(url, baseDomain, currentDepth, maxDepth, pagesScanned) {
    // Check limits
    if (currentDepth > maxDepth || pagesScanned.count >= maxDepth) {
      return;
    }

    // Check if already visited
    if (this.visitedUrls.has(url)) {
      return;
    }

    // Mark as visited
    this.visitedUrls.add(url);
    pagesScanned.count++;

    console.log(`Crawling [${pagesScanned.count}/${maxDepth}]: ${url}`);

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

      for (const link of links) {
        // If it's a video file, add to results
        if (this.isVideoFile(link)) {
          console.log(`Found video: ${link}`);

          // Get file size
          const size = await this.getFileSize(link);

          // Extract and clean filename
          const rawFilename = link.split('/').pop();
          const decodedFilename = this.cleanFilename(rawFilename);
          const cleanTitle = extractTitle(decodedFilename);
          const year = extractYear(decodedFilename);

          this.foundVideos.push({
            name: cleanTitle,
            rawName: rawFilename,
            path: new URL(link).pathname,
            url: link,
            size: size,
            sizeFormatted: this.formatSize(size),
            year: year,
            discoveredFrom: url,
          });
        }
        // If it's a page on the same domain, crawl it
        else if (this.shouldCrawl(link, baseDomain) && currentDepth < maxDepth && pagesScanned.count < maxDepth) {
          await this.crawlPage(link, baseDomain, currentDepth + 1, maxDepth, pagesScanned);
        }
      }
    }
  }

  /**
   * Main crawl function
   */
  async crawl(httpUrl, maxPages = 5) {
    try {
      // Reset state
      this.visitedUrls.clear();
      this.foundVideos = [];

      const urlObj = new URL(httpUrl);
      const baseDomain = urlObj.hostname;

      console.log(`Starting HTTP crawl: ${httpUrl}`);
      console.log(`Base domain: ${baseDomain}`);

      const pagesScanned = { count: 0 };

      // Start crawling
      await this.crawlPage(httpUrl, baseDomain, 0, maxPages, pagesScanned);

      return {
        success: true,
        pagesScanned: pagesScanned.count,
        videosFound: this.foundVideos.length,
        videos: this.foundVideos,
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

const { Client } = require('basic-ftp');
const { extractTitle, extractYear } = require('../utils/titleExtractor');

class FTPCrawler {
  constructor() {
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
  }

  /**
   * Check if a filename is a video file
   */
  isVideoFile(filename) {
    const lowerName = filename.toLowerCase();
    return this.videoExtensions.some((ext) => lowerName.endsWith(ext));
  }

  /**
   * Format bytes to human-readable size
   */
  formatSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Decode URL-encoded filename
   */
  decodeFilename(filename) {
    try {
      return decodeURIComponent(filename.replace(/%20/g, ' ')).replace(/\s+/g, ' ').trim();
    } catch (error) {
      return filename;
    }
  }

  /**
   * Recursively list files in FTP directory
   */
  async recursiveList(client, path, currentDepth, maxDepth, pagesScanned, callbacks = {}) {
    // If maxDepth is 0 or negative, crawl unlimited. Otherwise check limits.
    if (maxDepth > 0 && (currentDepth > maxDepth || pagesScanned.count >= maxDepth)) {
      return [];
    }

    try {
      console.log(`Scanning directory: ${path} (depth: ${currentDepth})`);
      pagesScanned.count++;

      // Emit progress event
      if (callbacks.onProgress) {
        callbacks.onProgress({
          pagesScanned: pagesScanned.count,
          maxPages: maxDepth,
          currentPath: path,
          currentDepth,
        });
      }

      const items = await client.list(path);
      let allFiles = [];

      for (const item of items) {
        const fullPath = path === '/' ? `/${item.name}` : `${path}/${item.name}`;

        if (item.isDirectory) {
          // Recursively scan subdirectories
          // If maxDepth is 0 or negative (unlimited), always recurse. Otherwise check limits.
          if (maxDepth <= 0 || (currentDepth < maxDepth && pagesScanned.count < maxDepth)) {
            const subFiles = await this.recursiveList(
              client,
              fullPath,
              currentDepth + 1,
              maxDepth,
              pagesScanned,
              callbacks
            );
            allFiles = allFiles.concat(subFiles);
          }
        } else if (item.isFile && this.isVideoFile(item.name)) {
          // Check file size limits
          if (item.size < this.minFileSize || item.size > this.maxFileSize) {
            console.log(`⚠ Skipping ${item.name}: size ${this.formatSize(item.size)} outside limits (min: ${this.formatSize(this.minFileSize)}, max: ${this.formatSize(this.maxFileSize)})`);
            continue;
          }

          // Add video file to results
          const decodedName = this.decodeFilename(item.name);
          const cleanTitle = extractTitle(decodedName);
          const year = extractYear(decodedName);
          const videoData = {
            name: cleanTitle,
            rawName: item.name,
            path: fullPath,
            size: item.size,
            sizeFormatted: this.formatSize(item.size),
            year: year,
            modifiedAt: item.modifiedAt,
          };
          allFiles.push(videoData);

          // Emit video_found event (without URL yet, will be added later)
          if (callbacks.onVideoFound) {
            callbacks.onVideoFound({ ...videoData, url: null });
          }
        }
      }

      return allFiles;
    } catch (error) {
      console.error(`Error scanning ${path}:`, error.message);
      return [];
    }
  }

  /**
   * Parse FTP URL to extract host, port, user, password
   */
  parseFtpUrl(ftpUrl) {
    try {
      const url = new URL(ftpUrl);
      return {
        host: url.hostname,
        port: url.port ? parseInt(url.port) : 21,
        user: url.username || 'anonymous',
        password: url.password || 'anonymous@',
      };
    } catch (error) {
      throw new Error('Invalid FTP URL format');
    }
  }

  /**
   * Main crawl function
   */
  async crawl(ftpUrl, maxPages = 10, callbacks = {}) {
    const client = new Client();
    client.ftp.timeout = 30000; // 30 second timeout

    const pagesScanned = { count: 0 };
    const videos = [];

    try {
      // Parse FTP URL
      const { host, port, user, password } = this.parseFtpUrl(ftpUrl);

      console.log(`Connecting to FTP: ${host}:${port} as ${user}`);

      // Connect to FTP server
      await client.access({
        host,
        port,
        user,
        password,
        secure: false,
      });

      console.log('Connected successfully!');

      // Start recursive crawl from root
      const foundVideos = await this.recursiveList(client, '/', 0, maxPages, pagesScanned, callbacks);

      // Add full URL to each video
      foundVideos.forEach((video) => {
        video.url = `ftp://${host}:${port}${video.path}`;

        // Emit video with URL (update event)
        if (callbacks.onVideoFound) {
          callbacks.onVideoFound(video);
        }
      });

      return {
        success: true,
        pagesScanned: pagesScanned.count,
        videosFound: foundVideos.length,
        videos: foundVideos,
      };
    } catch (error) {
      console.error('FTP Crawl Error:', error);
      return {
        success: false,
        error: error.message || 'Failed to connect to FTP server',
      };
    } finally {
      client.close();
    }
  }
}

module.exports = FTPCrawler;

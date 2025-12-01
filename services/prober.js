const axios = require('axios');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const ffmpeg = require('fluent-ffmpeg');
const ffprobeStatic = require('ffprobe-static');

// Set ffprobe path
ffmpeg.setFfprobePath(ffprobeStatic.path);

// Configuration
const CONFIG = {
  maxProbeBytes: 2 * 1024 * 1024, // 2MB max download
  minFileSize: parseInt(process.env.MIN_FILE_SIZE) || 500 * 1024 * 1024, // Use env or default 500MB minimum for movies
  maxMovieFileSize: parseInt(process.env.MAX_FILE_SIZE) || 3 * 1024 * 1024 * 1024, // Use env or default 3GB maximum for movies
  maxSeriesFileSize: parseInt(process.env.MAX_FILE_SIZE) || 1.5 * 1024 * 1024 * 1024, // Use env or default 1.5GB maximum for series
  minDuration: 7200, // 2 hours in seconds
  maxDuration: 14400, // 4 hours in seconds
  timeout: 30000, // 30s timeout
  probeTimeout: 15000, // 15s ffprobe timeout
  maxProbeAttempts: parseInt(process.env.PROBE_MAX_ATTEMPTS) || 2, // Max probe attempts before skipping
};

// In-memory tracking of probe failures (session-based, cleared on restart)
const probeFailures = new Map(); // key: url hash, value: attempt count

class Prober {
  /**
   * Check file size via HEAD request
   */
  async getFileInfo(url) {
    try {
      const response = await axios.head(url, {
        timeout: CONFIG.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VideoCrawler/1.0)',
        },
      });

      const contentLength = parseInt(response.headers['content-length']) || 0;
      const contentType = response.headers['content-type'] || '';
      const acceptRanges = response.headers['accept-ranges'] === 'bytes';

      return {
        success: true,
        contentLength,
        contentType,
        acceptRanges,
        sizeFormatted: this.formatSize(contentLength),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Check if file meets size criteria
   * For series: file must be <= 1.5GB
   * For movies: file must be >= 500MB and <= 3GB
   */
  meetsSizeCriteria(contentLength, isSeries = false) {
    if (isSeries) {
      // Series episodes: accept any size up to 1.5GB
      return contentLength > 0 && contentLength <= CONFIG.maxSeriesFileSize;
    } else {
      // Movies: must be between 500MB and 3GB
      return contentLength >= CONFIG.minFileSize && contentLength <= CONFIG.maxMovieFileSize;
    }
  }

  /**
   * Check if duration meets criteria (2-4 hours)
   */
  meetsDurationCriteria(durationSeconds) {
    return durationSeconds >= CONFIG.minDuration && durationSeconds <= CONFIG.maxDuration;
  }

  /**
   * Download partial file for probing (max 2MB)
   */
  async downloadPartial(url) {
    const tempFile = path.join(os.tmpdir(), `probe_${Date.now()}.part`);

    try {
      // Download first 2MB
      const response = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: CONFIG.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VideoCrawler/1.0)',
          Range: `bytes=0-${CONFIG.maxProbeBytes - 1}`,
        },
        maxContentLength: CONFIG.maxProbeBytes,
      });

      const buffer = Buffer.from(response.data);
      fs.writeFileSync(tempFile, buffer);

      return {
        success: true,
        tempFile,
        bytesDownloaded: buffer.length,
      };
    } catch (error) {
      // Clean up on error
      if (fs.existsSync(tempFile)) {
        fs.unlinkSync(tempFile);
      }
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Run ffprobe on file to get duration
   */
  async probeFile(filePath) {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve({ success: false, error: 'FFprobe timeout' });
      }, CONFIG.probeTimeout);

      ffmpeg.ffprobe(filePath, (err, metadata) => {
        clearTimeout(timeout);

        if (err) {
          resolve({ success: false, error: err.message });
          return;
        }

        const duration = metadata?.format?.duration;
        const streams = metadata?.streams || [];
        const videoStream = streams.find((s) => s.codec_type === 'video');

        resolve({
          success: true,
          duration: duration ? parseFloat(duration) : null,
          durationHuman: duration ? this.formatDuration(duration) : null,
          codec: videoStream?.codec_name || null,
          width: videoStream?.width || null,
          height: videoStream?.height || null,
          bitrate: metadata?.format?.bit_rate || null,
        });
      });
    });
  }

  /**
   * Try to probe video directly from URL (works for some servers)
   */
  async probeUrl(url) {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve({ success: false, error: 'FFprobe URL timeout' });
      }, CONFIG.probeTimeout);

      ffmpeg.ffprobe(url, (err, metadata) => {
        clearTimeout(timeout);

        if (err) {
          resolve({ success: false, error: err.message });
          return;
        }

        const duration = metadata?.format?.duration;

        resolve({
          success: true,
          duration: duration ? parseFloat(duration) : null,
          durationHuman: duration ? this.formatDuration(duration) : null,
          method: 'ffprobe_url',
        });
      });
    });
  }

  /**
   * Full probe workflow: check size, then try to get duration
   */
  async probe(url, isSeries = false) {
    const fileType = isSeries ? 'series episode' : 'movie';

    // Check probe failure history (in-memory)
    const urlHash = crypto.createHash('md5').update(url).digest('hex');
    const failureCount = probeFailures.get(urlHash) || 0;

    if (failureCount >= CONFIG.maxProbeAttempts) {
      console.log(`⚠ Skipping ${url.substring(url.lastIndexOf('/') + 1)}: Probe failed ${failureCount} times (limit: ${CONFIG.maxProbeAttempts})`);
      return null; // Skip - don't probe, don't save
    }

    if (failureCount > 0) {
      console.log(`⚠ Retry attempt ${failureCount + 1}/${CONFIG.maxProbeAttempts} for ${url.substring(url.lastIndexOf('/') + 1)}`);
    }

    console.log(`Probing ${fileType}: ${url}`);

    const recordFailure = () => {
      probeFailures.set(urlHash, failureCount + 1);
    };

    const clearFailure = () => {
      probeFailures.delete(urlHash);
    };

    // Step 1: Get file info via HEAD
    const fileInfo = await this.getFileInfo(url);
    if (!fileInfo.success) {
      recordFailure();
      return {
        success: false,
        error: `HEAD request failed: ${fileInfo.error}`,
        probeMethod: 'failed',
      };
    }

    // Step 2: Check size criteria
    if (!this.meetsSizeCriteria(fileInfo.contentLength, isSeries)) {
      let errorMsg;
      if (isSeries) {
        errorMsg = `File too large: ${fileInfo.sizeFormatted} (max 1.5GB for series)`;
      } else {
        // Determine if movie is too small or too large
        if (fileInfo.contentLength < CONFIG.minFileSize) {
          errorMsg = `File too small: ${fileInfo.sizeFormatted} (min 500MB for movies)`;
        } else {
          errorMsg = `File too large: ${fileInfo.sizeFormatted} (max 3GB for movies)`;
        }
      }

      return {
        success: false,
        error: errorMsg,
        probeMethod: 'head_only',
        contentLength: fileInfo.contentLength,
        sizeFormatted: fileInfo.sizeFormatted,
        skipped: true,
      };
    }

    console.log(`Size OK: ${fileInfo.sizeFormatted}, probing duration...`);

    // Step 3: Try direct URL probe first (faster, no download)
    const urlProbe = await this.probeUrl(url);
    if (urlProbe.success && urlProbe.duration) {
      const meetsDuration = this.meetsDurationCriteria(urlProbe.duration);
      clearFailure(); // Success - clear any previous failures
      return {
        success: true,
        contentLength: fileInfo.contentLength,
        sizeFormatted: fileInfo.sizeFormatted,
        duration: urlProbe.duration,
        durationHuman: urlProbe.durationHuman,
        probeMethod: 'ffprobe_url',
        bytesDownloaded: 0,
        meetsCriteria: meetsDuration,
        meetsDurationCriteria: meetsDuration,
      };
    }

    // Step 4: Download partial and probe
    console.log('URL probe failed, downloading partial file...');
    const download = await this.downloadPartial(url);
    if (!download.success) {
      recordFailure();
      return {
        success: false,
        error: `Download failed: ${download.error}`,
        probeMethod: 'failed',
        contentLength: fileInfo.contentLength,
        sizeFormatted: fileInfo.sizeFormatted,
      };
    }

    try {
      const probeResult = await this.probeFile(download.tempFile);

      if (probeResult.success && probeResult.duration) {
        const meetsDuration = this.meetsDurationCriteria(probeResult.duration);
        clearFailure(); // Success - clear any previous failures
        return {
          success: true,
          contentLength: fileInfo.contentLength,
          sizeFormatted: fileInfo.sizeFormatted,
          duration: probeResult.duration,
          durationHuman: probeResult.durationHuman,
          codec: probeResult.codec,
          width: probeResult.width,
          height: probeResult.height,
          probeMethod: 'ffprobe_partial',
          bytesDownloaded: download.bytesDownloaded,
          meetsCriteria: meetsDuration,
          meetsDurationCriteria: meetsDuration,
        };
      }

      // Duration couldn't be determined from partial - this is a failure
      recordFailure();
      return {
        success: true,
        contentLength: fileInfo.contentLength,
        sizeFormatted: fileInfo.sizeFormatted,
        duration: null,
        durationHuman: null,
        probeMethod: 'ffprobe_partial',
        bytesDownloaded: download.bytesDownloaded,
        meetsCriteria: null, // Unknown - duration not detected
        note: 'Duration could not be determined from partial file',
      };
    } finally {
      // Clean up temp file
      if (fs.existsSync(download.tempFile)) {
        fs.unlinkSync(download.tempFile);
      }
    }
  }

  /**
   * Format bytes to human readable
   */
  formatSize(bytes) {
    if (!bytes) return 'Unknown';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) {
      bytes /= 1024;
      i++;
    }
    return `${bytes.toFixed(2)} ${units[i]}`;
  }

  /**
   * Format seconds to human readable duration
   */
  formatDuration(seconds) {
    if (!seconds) return null;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    if (h > 0) {
      return `${h}h ${m}m ${s}s`;
    }
    return `${m}m ${s}s`;
  }
}

module.exports = Prober;
module.exports.CONFIG = CONFIG;

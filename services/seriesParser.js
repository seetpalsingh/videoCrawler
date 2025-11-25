const db = require('./database');

class SeriesParser {
  constructor() {
    this.episodePatterns = [
      { regex: /S(\d+)E(\d+)/i, type: 'standard' },      // S01E05, S1E5
      { regex: /(\d+)x(\d+)/i, type: 'shorthand' },       // 1x05, 01x05
      { regex: /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i, type: 'long' }, // Season 1 Episode 5
      { regex: /Ep?\.?\s*(\d+)/i, type: 'episode_only' }, // Ep5, E5, Episode 5
      { regex: /Part[\s.]?(\d+)/i, type: 'part' },        // Part 5
    ];
  }

  /**
   * Parse episode information from filename and path
   */
  parseEpisodeInfo(filename, path, url) {
    // Detect episode pattern in filename
    const episodeMatch = this.detectEpisodePattern(filename);
    if (!episodeMatch) {
      return null; // Not a series episode
    }

    // Extract series name from PATH, not filename
    const seriesName = this.extractSeriesName(url, path);
    if (!seriesName) {
      return null; // Can't determine series
    }

    return {
      seriesName,
      season: episodeMatch.season,
      episode: episodeMatch.episode,
      pattern: episodeMatch.pattern,
      type: episodeMatch.type
    };
  }

  /**
   * Detect episode pattern in filename
   */
  detectEpisodePattern(filename) {
    for (const { regex, type } of this.episodePatterns) {
      const match = filename.match(regex);
      if (match) {
        // Handle patterns with both season and episode
        if (match[2]) {
          return {
            season: parseInt(match[1]),
            episode: parseInt(match[2]),
            pattern: match[0],
            type
          };
        }
        // Handle episode-only patterns (assume season 1)
        else if (type === 'episode_only' || type === 'part') {
          return {
            season: 1,
            episode: parseInt(match[1]),
            pattern: match[0],
            type
          };
        }
      }
    }

    return null;
  }

  /**
   * Extract series name from directory path/parent folder
   */
  extractSeriesName(url, path) {
    // Strategy 1: Use directory structure from path
    if (path) {
      try {
        // Decode URL-encoded path
        const decodedPath = decodeURIComponent(path);
        const pathParts = decodedPath.split('/').filter(Boolean);

        if (pathParts.length >= 2) {
          // Get parent folder (likely series name)
          const seriesFolder = pathParts[pathParts.length - 2];
          const cleaned = this.cleanSeriesName(seriesFolder);
          if (cleaned) return cleaned;
        }
      } catch (error) {
        // Failed to decode, continue to strategy 2
      }
    }

    // Strategy 2: Extract from URL path
    try {
      const urlObj = new URL(url);
      const decodedPathname = decodeURIComponent(urlObj.pathname);
      const urlParts = decodedPathname.split('/').filter(Boolean);

      // Use second-to-last part as series name
      if (urlParts.length >= 2) {
        const seriesFolder = urlParts[urlParts.length - 2];
        return this.cleanSeriesName(seriesFolder);
      }
    } catch (error) {
      // Invalid URL
    }

    return null;
  }

  /**
   * Clean series name from folder name
   */
  cleanSeriesName(folderName) {
    if (!folderName) return null;

    let cleaned = folderName
      .replace(/\./g, ' ')                    // Breaking.Bad -> Breaking Bad
      .replace(/Season[\s.]*\d+/gi, '')       // Remove "Season 01"
      .replace(/\d{4}/g, '')                  // Remove years
      .replace(/\[.*?\]/g, '')                // Remove [tags]
      .replace(/\(.*?\)/g, '')                // Remove (tags)
      .replace(/1080p|720p|480p/gi, '')       // Remove quality
      .replace(/WEBRip|HDTS|BluRay|DVDRip/gi, '') // Remove release type
      .replace(/x264|x265|HEVC/gi, '')        // Remove codec
      .replace(/\s+/g, ' ')                   // Collapse spaces
      .trim();

    // Return null if nothing left after cleaning
    return cleaned.length > 0 ? cleaned : null;
  }

  /**
   * Convert text to URL-friendly slug
   */
  slugify(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  /**
   * Process video and link to series if applicable
   */
  async processVideo(video) {
    if (!video || !video.id) {
      return null;
    }

    const episodeInfo = this.parseEpisodeInfo(
      video.rawName || '',
      video.path || '',
      video.url || ''
    );

    if (!episodeInfo) {
      // Not a series episode
      return null;
    }

    try {
      // Find or create series
      let series = db.findSeries(episodeInfo.seriesName);

      if (!series) {
        const seriesId = db.createSeries({
          series_name: episodeInfo.seriesName,
          series_slug: this.slugify(episodeInfo.seriesName)
        });

        if (seriesId) {
          series = db.findSeries(episodeInfo.seriesName);
        }
      }

      if (!series) {
        console.error('Failed to create/find series:', episodeInfo.seriesName);
        return null;
      }

      // Link episode to series
      const episodeId = db.createEpisode({
        series_id: series.id,
        video_id: video.id,
        season_number: episodeInfo.season,
        episode_number: episodeInfo.episode,
        episode_title: video.name || video.rawName,
        detected_pattern: episodeInfo.pattern
      });

      if (episodeId) {
        // Update series counts
        db.updateSeriesCounts(series.id);
        console.log(`Linked ${episodeInfo.seriesName} S${episodeInfo.season}E${episodeInfo.episode} to series`);
        return {
          seriesId: series.id,
          episodeId,
          ...episodeInfo
        };
      }
    } catch (error) {
      console.error('Error processing series:', error.message);
    }

    return null;
  }
}

module.exports = SeriesParser;

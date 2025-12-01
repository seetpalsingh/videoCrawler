const db = require('./database');

class SeriesParser {
  constructor() {
    this.episodePatterns = [
      { regex: /S(\d+)E(\d+)/i, type: 'standard' },      // S01E05, S1E5
      { regex: /S(\d+)\s+E(\d+)/i, type: 'standard' },   // S01 E16, S1 E5 (with space)
      // More restrictive: only match if NOT preceded by quality indicators
      { regex: /(?<![\d])(\d{1,2})x(\d{1,3})(?![\d])/i, type: 'shorthand' },  // 1x05, 2x10 (but not 720p x264)
      { regex: /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i, type: 'long' }, // Season 1 Episode 5
      // More restrictive: only match episode numbers 1-999, not years like 2024
      { regex: /\bEp?\.?\s*(\d{1,3})\b/i, type: 'episode_only' }, // Ep5, E5, Episode 5 (1-999 only)
      { regex: /\bPart[\s.]?(\d{1,3})\b/i, type: 'part' },        // Part 5 (1-999 only)
    ];

    // Patterns that should NEVER be considered episodes (quality/codec indicators)
    this.excludePatterns = [
      /\b(720|1080|480|2160)p?\b/i,    // Quality: 720p, 1080p, etc.
      /\bx26[45]\b/i,                   // Codecs: x264, x265
      /\bHEVC\b/i,                      // Codec: HEVC
      /\b(19|20)\d{2}\b/,               // Years: 1900-2099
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
   * Extract clean series name from title field
   * Title format: "Series Name S01 E05 Extra Info"
   */
  extractSeriesNameFromTitle(title) {
    if (!title) return null;

    // Remove episode patterns to get just the series name
    let seriesName = title
      // Remove S##E## or S## E## patterns
      .replace(/\s*S\d+\s*E\d+.*$/i, '')
      .replace(/\s*S\d+\s+E\d+.*$/i, '')
      // Remove ##x## patterns (1x05)
      .replace(/\s*\d+x\d+.*$/i, '')
      // Remove "Season X Episode Y" patterns
      .replace(/\s*Season\s+\d+.*$/i, '')
      // Remove "Episode X" or "Ep X" patterns
      .replace(/\s*Ep?(isode)?\s*\d+.*$/i, '')
      // Remove quality/language/format indicators
      .replace(/\s*(Hindi|English|Tamil|Telugu|Dubbed|ESub|SSub).*$/i, '')
      .replace(/\s*(720p|1080p|480p|2160p|4K).*$/i, '')
      .replace(/\s*(WEBRip|HDTS|BluRay|DVDRip|WEB-DL).*$/i, '')
      .replace(/\s*(x264|x265|HEVC|H\.?264|H\.?265).*$/i, '')
      // Remove years
      .replace(/\s*\(?\d{4}\)?.*$/i, '')
      // Remove common tags
      .replace(/\s*\[.*?\].*$/i, '')
      // Clean up extra spaces
      .replace(/\s+/g, ' ')
      .trim();

    return seriesName || null;
  }

  /**
   * Detect episode pattern in filename
   */
  detectEpisodePattern(filename) {
    // Decode URL-encoded filenames (e.g., %20 -> space)
    let decodedFilename = filename;
    try {
      decodedFilename = decodeURIComponent(filename);
    } catch (e) {
      // If decoding fails, use original filename
    }

    // First check if filename contains quality/codec indicators that should be excluded
    for (const excludePattern of this.excludePatterns) {
      if (excludePattern.test(decodedFilename)) {
        // Check if the match would conflict with episode pattern
        const hasConflict = this.checkExcludeConflict(decodedFilename);
        if (hasConflict) {
          return null; // Don't treat as episode if it contains quality/codec markers
        }
      }
    }

    for (const { regex, type } of this.episodePatterns) {
      const match = decodedFilename.match(regex);
      if (match) {
        // Additional validation: don't match if the pattern is part of quality indicators
        const matchedText = match[0];

        // Skip if matched pattern looks like a quality indicator (e.g., "20x264" from "720p x264")
        if (type === 'shorthand') {
          const season = parseInt(match[1]);
          const episode = parseInt(match[2]);

          // Suspicious: season 20+ and episode 64, 65, 264, 265 (likely x264/x265)
          if ((season === 20 || season === 80 || season === 8) && (episode === 264 || episode === 265 || episode === 64 || episode === 65)) {
            continue; // Skip this match
          }

          // Suspicious: very high episode numbers (>100) usually indicate false positives
          if (episode > 100) {
            continue; // Skip this match
          }
        }

        // Skip if matched pattern is a year (e.g., "e.2024")
        if (type === 'episode_only') {
          const epNum = parseInt(match[1]);
          if (epNum >= 1900 && epNum <= 2099) {
            continue; // Skip years
          }

          // Skip low episode numbers (1-9) if followed by a year
          // e.g., "Movie.2.2024" or "Smile.2.2024" (these are sequels, not episodes)
          if (epNum <= 9) {
            const yearPattern = /e\.?(\d{1})\D*(19|20)\d{2}/i;
            if (yearPattern.test(filename)) {
              continue; // Skip movie sequels
            }
          }
        }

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
   * Check if exclude patterns would conflict with episode detection
   */
  checkExcludeConflict(filename) {
    // Check for specific patterns that indicate NOT a series
    // e.g., "720p x264" should not be treated as "20x264"
    if (/\b(720|1080|480|2160)p?\s*x26[45]\b/i.test(filename)) {
      return true; // Conflict detected
    }
    return false;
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
      let series = await db.findSeries(episodeInfo.seriesName);

      if (!series) {
        const seriesId = await db.createSeries({
          series_name: episodeInfo.seriesName,
          series_slug: this.slugify(episodeInfo.seriesName)
        });

        if (seriesId) {
          series = await db.findSeries(episodeInfo.seriesName);
        }
      }

      if (!series) {
        console.error('Failed to create/find series:', episodeInfo.seriesName);
        return null;
      }

      // Link episode to series with full video metadata
      const episodeId = await db.createEpisode({
        series_id: series.id,
        video_id: video.id,
        season_number: episodeInfo.season,
        episode_number: episodeInfo.episode,
        episode_title: video.name || video.rawName,
        detected_pattern: episodeInfo.pattern,
        // Video metadata
        url: video.url,
        raw_name: video.rawName,
        size_formatted: video.sizeFormatted,
        duration_seconds: video.duration,
        duration_human: video.durationHuman,
        language_code: video.languageCode,
        languages: video.languages,
        has_subtitles: video.hasSubtitles
      });

      if (episodeId) {
        // Update series counts
        await db.updateSeriesCounts(series.id);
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

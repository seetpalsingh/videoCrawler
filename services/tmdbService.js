const axios = require('axios');
const https = require('https');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

class TMDBService {
  constructor() {
    this.apiKey = process.env.TMDB_API_KEY;
    this.apiBaseUrl = process.env.TMDB_API_BASE_URL || 'https://api.themoviedb.org/3';
    this.imageBaseUrl = process.env.TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p';
    this.posterSize = process.env.TMDB_POSTER_SIZE || 'w500';

    if (!this.apiKey) {
      console.warn('⚠️  TMDB_API_KEY not found in environment variables');
    }

    // Create HTTPS agent with keep-alive disabled for better Docker network compatibility
    this.httpsAgent = new https.Agent({
      keepAlive: false,
      maxSockets: 50,
      timeout: 10000
    });

    // Rate limiting: TMDB free tier = 40 requests/10 seconds
    this.requestCount = 0;
    this.requestWindowStart = Date.now();
  }

  /**
   * Search for a movie by title and year
   * @param {string} title - Movie title
   * @param {string} year - Release year (optional)
   * @returns {Promise<Object|null>} Search results
   */
  async searchMovie(title, year = null) {
    if (!this.apiKey) {
      throw new Error('TMDB API key not configured');
    }

    const params = {
      api_key: this.apiKey,
      query: title,
      include_adult: false
    };

    if (year) {
      params.year = year;
    }

    try {
      const response = await this.makeRequest('/search/movie', params);
      return response.data.results[0] || null; // Return best match
    } catch (error) {
      console.error(`TMDB search error for "${title}":`, error.message);
      return null;
    }
  }

  /**
   * Search for a TV series by name
   * @param {string} name - Series name
   * @param {number} year - First air year (optional)
   * @returns {Promise<Object|null>} Search results
   */
  async searchTVShow(name, year = null) {
    if (!this.apiKey) {
      throw new Error('TMDB API key not configured');
    }

    const params = {
      api_key: this.apiKey,
      query: name,
      include_adult: false
    };

    if (year) {
      params.first_air_date_year = year;
    }

    try {
      const response = await this.makeRequest('/search/tv', params);
      return response.data.results[0] || null;
    } catch (error) {
      console.error(`TMDB TV search error for "${name}":`, error.message);
      return null;
    }
  }

  /**
   * Construct full poster URL from poster_path
   * @param {string} posterPath - Poster path from TMDB (e.g., "/74OqO31AaubZGgreiHIomFyOXUx.jpg")
   * @param {string} size - Poster size (w200, w300, w500, w780, original)
   * @returns {string|null} Full poster URL
   */
  getPosterUrl(posterPath, size = null) {
    if (!posterPath) return null;
    const posterSize = size || this.posterSize;
    return `${this.imageBaseUrl}/${posterSize}${posterPath}`;
  }

  /**
   * Rate-limited API request
   * @private
   */
  async makeRequest(endpoint, params) {
    // Simple rate limiting: max 4 requests/second
    await this.rateLimitDelay();

    const response = await axios.get(`${this.apiBaseUrl}${endpoint}`, {
      params,
      timeout: 10000,
      httpsAgent: this.httpsAgent
    });

    return response;
  }

  /**
   * Rate limit delay - 250ms between requests
   * @private
   */
  async rateLimitDelay() {
    // Reset counter every 10 seconds
    const now = Date.now();
    if (now - this.requestWindowStart > 10000) {
      this.requestCount = 0;
      this.requestWindowStart = now;
    }

    // If we've hit the rate limit, wait
    if (this.requestCount >= 40) {
      const waitTime = 10000 - (now - this.requestWindowStart);
      if (waitTime > 0) {
        console.log(`⏳ Rate limit reached, waiting ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        this.requestCount = 0;
        this.requestWindowStart = Date.now();
      }
    }

    // Simple delay between requests
    await new Promise(resolve => setTimeout(resolve, 250));
    this.requestCount++;
  }

  /**
   * Get TMDB configuration (poster sizes, image base URL)
   * @returns {Object} Configuration object
   */
  getConfig() {
    return {
      imageBaseUrl: this.imageBaseUrl,
      posterSize: this.posterSize,
      availableSizes: ['w200', 'w300', 'w500', 'w780', 'original'],
      apiConfigured: !!this.apiKey
    };
  }

  /**
   * Test TMDB API connection
   * @returns {Promise<boolean>} True if API is working
   */
  async testConnection() {
    if (!this.apiKey) {
      return false;
    }

    try {
      const response = await axios.get(`${this.apiBaseUrl}/configuration`, {
        params: { api_key: this.apiKey },
        timeout: 5000,
        httpsAgent: this.httpsAgent
      });
      return response.status === 200;
    } catch (error) {
      console.error('TMDB API connection test failed:', error.message);
      return false;
    }
  }

  /**
   * Download poster image from TMDB and save locally
   * @param {string} posterPath - TMDB poster path (e.g., "/abc123.jpg")
   * @param {string} saveDirectory - Local directory to save (e.g., "public/posters/movies")
   * @param {string} filename - Filename to save as (e.g., "123_456.jpg")
   * @param {string} size - Poster size (default: w500)
   * @returns {Promise<string|null>} Local file path if successful, null if failed
   */
  async downloadPoster(posterPath, saveDirectory, filename, size = null) {
    if (!posterPath) {
      return null;
    }

    try {
      // Construct full poster URL
      const posterUrl = this.getPosterUrl(posterPath, size);

      // Ensure directory exists
      if (!fs.existsSync(saveDirectory)) {
        fs.mkdirSync(saveDirectory, { recursive: true });
      }

      // Full path for saving
      const fullPath = path.join(saveDirectory, filename);

      // Download image
      const response = await axios.get(posterUrl, {
        responseType: 'arraybuffer',
        timeout: 10000,
        maxContentLength: 10 * 1024 * 1024, // 10MB max
        httpsAgent: this.httpsAgent
      });

      // Save to file
      fs.writeFileSync(fullPath, response.data);

      return fullPath;
    } catch (error) {
      console.error(`Failed to download poster ${posterPath}:`, error.message);
      return null;
    }
  }

  /**
   * Download and save poster for a video with TMDB data
   * @param {Object} tmdbData - TMDB search result
   * @param {number} videoId - Video database ID
   * @param {string} type - 'movie' or 'series'
   * @returns {Promise<Object|null>} {localPath, tmdbId, posterPath} or null
   */
  async downloadAndSavePoster(tmdbData, videoId, type = 'movie') {
    if (!tmdbData || !tmdbData.poster_path) {
      return null;
    }

    try {
      // Determine save directory
      const saveDir = path.join(__dirname, '..', 'public', 'posters', type === 'series' ? 'series' : 'movies');

      // Create filename: {videoId}_{tmdbId}.jpg
      const extension = path.extname(tmdbData.poster_path) || '.jpg';
      const filename = `${videoId}_${tmdbData.id}${extension}`;

      // Download poster
      const fullPath = await this.downloadPoster(
        tmdbData.poster_path,
        saveDir,
        filename
      );

      if (!fullPath) {
        return null;
      }

      // Return relative path for database storage
      const relativePath = `/posters/${type === 'series' ? 'series' : 'movies'}/${filename}`;

      return {
        localPath: relativePath,
        tmdbId: tmdbData.id,
        posterPath: tmdbData.poster_path,
        fullPath: fullPath
      };
    } catch (error) {
      console.error(`Failed to download and save poster for video ${videoId}:`, error.message);
      return null;
    }
  }
}

module.exports = new TMDBService();

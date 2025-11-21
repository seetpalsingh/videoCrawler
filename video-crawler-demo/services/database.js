const mysql = require('mysql2/promise');
const dbConfig = require('../config/database');

let pool = null;

/**
 * Initialize database connection pool
 */
async function initDatabase() {
  try {
    pool = mysql.createPool(dbConfig);

    // Test connection
    const connection = await pool.getConnection();
    console.log('Database connected successfully');
    connection.release();

    return true;
  } catch (error) {
    console.error('Database connection failed:', error.message);
    console.log('Running in memory-only mode');
    return false;
  }
}

/**
 * Get pool instance
 */
function getPool() {
  return pool;
}

/**
 * Save discovered video to database
 */
async function saveVideo(video) {
  if (!pool) return null;

  try {
    const [result] = await pool.execute(
      `INSERT INTO discovered_videos
       (source_url, file_url, domain, title, year, file_format, content_length, size_formatted, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE
       content_length = VALUES(content_length),
       size_formatted = VALUES(size_formatted)`,
      [
        video.discoveredFrom || '',
        video.url,
        new URL(video.url).hostname,
        video.name || '',
        video.year || null,
        video.format || '',
        video.size || null,
        video.sizeFormatted || ''
      ]
    );
    return result.insertId || result.affectedRows;
  } catch (error) {
    console.error('Error saving video:', error.message);
    return null;
  }
}

/**
 * Save multiple videos
 */
async function saveVideos(videos) {
  if (!pool || !videos.length) return 0;

  let saved = 0;
  for (const video of videos) {
    const result = await saveVideo(video);
    if (result) saved++;
  }
  return saved;
}

/**
 * Get all discovered videos
 */
async function getVideos(options = {}) {
  if (!pool) return [];

  try {
    const limit = options.limit || 100;
    const offset = options.offset || 0;

    const [rows] = await pool.execute(
      `SELECT * FROM discovered_videos ORDER BY discovered_at DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    return rows;
  } catch (error) {
    console.error('Error fetching videos:', error.message);
    return [];
  }
}

/**
 * Save crawl job
 */
async function createCrawlJob(sourceUrl, jobType = 'http_crawl') {
  if (!pool) return null;

  try {
    const [result] = await pool.execute(
      `INSERT INTO crawl_jobs (source_url, job_type, status) VALUES (?, ?, 'running')`,
      [sourceUrl, jobType]
    );
    return result.insertId;
  } catch (error) {
    console.error('Error creating job:', error.message);
    return null;
  }
}

/**
 * Update crawl job
 */
async function updateCrawlJob(jobId, data) {
  if (!pool || !jobId) return false;

  try {
    await pool.execute(
      `UPDATE crawl_jobs SET
       status = ?, pages_processed = ?, videos_found = ?, completed_at = NOW()
       WHERE id = ?`,
      [data.status || 'completed', data.pagesProcessed || 0, data.videosFound || 0, jobId]
    );
    return true;
  } catch (error) {
    console.error('Error updating job:', error.message);
    return false;
  }
}

/**
 * Add crawl source
 */
async function addSource(url, priority = 0, depthLimit = 5) {
  if (!pool) return null;

  try {
    const domain = new URL(url).hostname;
    const [result] = await pool.execute(
      `INSERT INTO crawl_sources (url, domain, priority, depth_limit)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE priority = VALUES(priority)`,
      [url, domain, priority, depthLimit]
    );
    return result.insertId || result.affectedRows;
  } catch (error) {
    console.error('Error adding source:', error.message);
    return null;
  }
}

/**
 * Get crawl sources
 */
async function getSources(enabledOnly = true) {
  if (!pool) return [];

  try {
    const query = enabledOnly
      ? 'SELECT * FROM crawl_sources WHERE enabled = TRUE ORDER BY priority DESC'
      : 'SELECT * FROM crawl_sources ORDER BY priority DESC';
    const [rows] = await pool.execute(query);
    return rows;
  } catch (error) {
    console.error('Error fetching sources:', error.message);
    return [];
  }
}

/**
 * Get crawl history
 */
async function getCrawlHistory(limit = 10) {
  if (!pool) return [];

  try {
    const [rows] = await pool.execute(
      'SELECT * FROM crawl_jobs ORDER BY started_at DESC LIMIT ?',
      [limit]
    );
    return rows;
  } catch (error) {
    console.error('Error fetching history:', error.message);
    return [];
  }
}

module.exports = {
  initDatabase,
  getPool,
  saveVideo,
  saveVideos,
  getVideos,
  createCrawlJob,
  updateCrawlJob,
  addSource,
  getSources,
  getCrawlHistory
};

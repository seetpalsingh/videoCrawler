const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db = null;

/**
 * Initialize SQLite database
 */
function initDatabase() {
  try {
    const dbPath = path.join(__dirname, '..', 'data', 'videos.db');

    // Ensure data directory exists
    const dataDir = path.dirname(dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    db = new Database(dbPath);

    // Create tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS discovered_videos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_url TEXT,
        file_url TEXT UNIQUE,
        domain TEXT,
        title TEXT,
        raw_name TEXT,
        year TEXT,
        file_format TEXT,
        content_length INTEGER,
        size_formatted TEXT,
        duration_seconds REAL,
        duration_human TEXT,
        probe_method TEXT,
        bytes_downloaded INTEGER DEFAULT 0,
        meets_criteria INTEGER,
        status TEXT DEFAULT 'pending',
        discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crawl_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_url TEXT,
        job_type TEXT,
        status TEXT DEFAULT 'pending',
        pages_processed INTEGER DEFAULT 0,
        videos_found INTEGER DEFAULT 0,
        started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME
      );

      CREATE INDEX IF NOT EXISTS idx_videos_domain ON discovered_videos(domain);
    `);

    console.log('SQLite database initialized');
    return true;
  } catch (error) {
    console.error('Database initialization failed:', error.message);
    return false;
  }
}

/**
 * Save discovered video to database
 */
function saveVideo(video) {
  if (!db) return null;

  try {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO discovered_videos
      (source_url, file_url, domain, title, raw_name, year, file_format, content_length, size_formatted,
       duration_seconds, duration_human, probe_method, bytes_downloaded, meets_criteria)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      video.discoveredFrom || '',
      video.url,
      new URL(video.url).hostname,
      video.name || '',
      video.rawName || '',
      video.year || null,
      video.format || '',
      video.size || null,
      video.sizeFormatted || '',
      video.duration || null,
      video.durationHuman || null,
      video.probeMethod || null,
      video.bytesDownloaded || 0,
      video.meetsCriteria !== undefined ? (video.meetsCriteria ? 1 : 0) : null
    );
    return result.lastInsertRowid;
  } catch (error) {
    console.error('Error saving video:', error.message);
    return null;
  }
}

/**
 * Save multiple videos
 */
function saveVideos(videos) {
  if (!db || !videos.length) return 0;

  let saved = 0;
  const insertMany = db.transaction((vids) => {
    for (const video of vids) {
      if (saveVideo(video)) saved++;
    }
  });

  try {
    insertMany(videos);
  } catch (error) {
    console.error('Error saving videos:', error.message);
  }
  return saved;
}

/**
 * Get all discovered videos
 */
function getVideos(options = {}) {
  if (!db) return [];

  try {
    const limit = options.limit || 100;
    const offset = options.offset || 0;

    const stmt = db.prepare(`
      SELECT id, source_url as discoveredFrom, file_url as url, domain,
        title as name, raw_name as rawName, year,
        file_format as format, content_length as size,
        size_formatted as sizeFormatted, duration_seconds as duration,
        duration_human as durationHuman, probe_method as probeMethod,
        meets_criteria as meetsCriteria, discovered_at as discoveredAt
      FROM discovered_videos ORDER BY discovered_at DESC LIMIT ? OFFSET ?
    `);

    return stmt.all(limit, offset);
  } catch (error) {
    console.error('Error fetching videos:', error.message);
    return [];
  }
}

/**
 * Save crawl job
 */
function createCrawlJob(sourceUrl, jobType = 'http_crawl') {
  if (!db) return null;
  try {
    const stmt = db.prepare('INSERT INTO crawl_jobs (source_url, job_type, status) VALUES (?, ?, ?)');
    return stmt.run(sourceUrl, jobType, 'running').lastInsertRowid;
  } catch (error) {
    return null;
  }
}

/**
 * Update crawl job
 */
function updateCrawlJob(jobId, data) {
  if (!db || !jobId) return false;
  try {
    const stmt = db.prepare('UPDATE crawl_jobs SET status = ?, pages_processed = ?, videos_found = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?');
    stmt.run(data.status || 'completed', data.pagesProcessed || 0, data.videosFound || 0, jobId);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Add crawl source
 */
function addSource(url, priority = 0, depthLimit = 5) {
  return null;
}

/**
 * Get crawl sources
 */
function getSources() {
  return [];
}

/**
 * Get crawl history
 */
function getCrawlHistory(limit = 10) {
  if (!db) return [];
  try {
    return db.prepare('SELECT * FROM crawl_jobs ORDER BY started_at DESC LIMIT ?').all(limit);
  } catch (error) {
    return [];
  }
}

module.exports = {
  initDatabase,
  saveVideo,
  saveVideos,
  getVideos,
  createCrawlJob,
  updateCrawlJob,
  addSource,
  getSources,
  getCrawlHistory
};

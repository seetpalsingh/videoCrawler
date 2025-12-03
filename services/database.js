const dbConfig = require('../config/database');

let db = null;
let dbType = dbConfig.type;

/**
 * Initialize database based on configuration
 */
function initDatabase() {
  try {
    console.log(`Initializing ${dbType.toUpperCase()} database...`);

    if (dbType === 'mysql') {
      return initMySQL();
    } else {
      return initSQLite();
    }
  } catch (error) {
    console.error('Database initialization failed:', error.message);
    return false;
  }
}

/**
 * Initialize MySQL database
 */
function initMySQL() {
  try {
    const mysql = require('mysql2');
    const config = dbConfig.mysql;

    // Create connection pool
    db = mysql.createPool(config);

    // Test connection
    db.getConnection((err, connection) => {
      if (err) {
        console.error('MySQL connection failed:', err.message);
        console.log('Falling back to SQLite...');
        dbType = 'sqlite';
        return initSQLite();
      }

      console.log('MySQL connected successfully!');
      console.log(`Database: ${config.database}@${config.host}`);

      // Initialize schema
      createMySQLSchema(connection);
      // Run migrations
      migrateMySQLSchema(connection);
      connection.release();
    });

    return true;
  } catch (error) {
    console.error('MySQL initialization error:', error.message);
    console.log('Falling back to SQLite...');
    dbType = 'sqlite';
    return initSQLite();
  }
}

/**
 * Initialize SQLite database
 */
function initSQLite() {
  try {
    const Database = require('better-sqlite3');
    const path = require('path');
    const fs = require('fs');

    const dbPath = path.join(__dirname, '..', 'data', 'videos.db');

    // Ensure data directory exists
    const dataDir = path.dirname(dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    db = new Database(dbPath);
    createSQLiteSchema();

    console.log('SQLite database initialized');
    return true;
  } catch (error) {
    console.error('SQLite initialization failed:', error.message);
    return false;
  }
}

/**
 * Migrate MySQL schema - add missing columns
 */
function migrateMySQLSchema(connection) {
  const migrations = [
    `ALTER TABLE discovered_videos ADD COLUMN source_url_hash VARCHAR(64) AFTER source_url`,
    `ALTER TABLE discovered_videos ADD INDEX idx_source_url_hash (source_url_hash)`,
    `ALTER TABLE crawl_sources ADD COLUMN url_hash VARCHAR(64) UNIQUE AFTER url`,
  ];

  migrations.forEach((migration) => {
    connection.query(migration, (err) => {
      if (
        err &&
        !err.message.includes('Duplicate column name') &&
        !err.message.includes('Duplicate key name')
      ) {
        console.error('Migration error:', err.message);
      }
    });
  });
}

/**
 * Create MySQL schema
 */
function createMySQLSchema(connection) {
  const schema = `
    CREATE TABLE IF NOT EXISTS discovered_videos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      source_url TEXT,
      source_url_hash VARCHAR(64),
      file_url TEXT,
      file_url_hash VARCHAR(64) UNIQUE,
      domain VARCHAR(255),
      title VARCHAR(500),
      raw_name VARCHAR(500),
      year VARCHAR(10),
      file_format VARCHAR(20),
      content_length BIGINT,
      size_formatted VARCHAR(50),
      duration_seconds DECIMAL(10,2),
      duration_human VARCHAR(50),
      probe_method VARCHAR(50),
      bytes_downloaded INT DEFAULT 0,
      meets_criteria TINYINT(1),
      language_code VARCHAR(10),
      languages TEXT,
      has_subtitles TINYINT(1) DEFAULT 0,
      status VARCHAR(20) DEFAULT 'pending',
      discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_domain (domain),
      INDEX idx_status (status),
      INDEX idx_discovered (discovered_at),
      INDEX idx_source_url_hash (source_url_hash),
      INDEX idx_language (language_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS crawl_jobs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      source_url TEXT,
      job_type VARCHAR(50),
      status VARCHAR(20) DEFAULT 'pending',
      pages_processed INT DEFAULT 0,
      videos_found INT DEFAULT 0,
      started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP NULL,
      INDEX idx_status (status),
      INDEX idx_started (started_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS crawl_sources (
      id INT AUTO_INCREMENT PRIMARY KEY,
      url TEXT NOT NULL,
      url_hash VARCHAR(64) UNIQUE,
      domain VARCHAR(255),
      enabled TINYINT(1) DEFAULT 1,
      priority INT DEFAULT 0,
      depth_limit INT DEFAULT 5,
      added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_crawled_at TIMESTAMP NULL,
      INDEX idx_domain (domain),
      INDEX idx_enabled (enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS ftp_servers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      host VARCHAR(191) NOT NULL UNIQUE,
      port INT DEFAULT 21,
      anonymous_allowed TINYINT(1) DEFAULT 0,
      last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      videos_count INT DEFAULT 0,
      status VARCHAR(20) DEFAULT 'active',
      error_message TEXT,
      INDEX idx_host (host),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS video_series (
      id INT AUTO_INCREMENT PRIMARY KEY,
      series_name VARCHAR(500) NOT NULL,
      series_slug VARCHAR(500) UNIQUE,
      total_episodes INT DEFAULT 0,
      total_seasons INT DEFAULT 0,
      discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_series_name (series_name(255)),
      INDEX idx_series_slug (series_slug(255))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS video_episodes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      series_id INT NOT NULL,
      video_id INT NOT NULL,
      season_number INT,
      episode_number INT,
      episode_title VARCHAR(500),
      detected_pattern VARCHAR(100),
      FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES discovered_videos(id) ON DELETE CASCADE,
      UNIQUE KEY unique_episode (series_id, season_number, episode_number),
      INDEX idx_episodes_series (series_id),
      INDEX idx_episodes_season (season_number),
      INDEX idx_episodes_episode (episode_number)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  const statements = schema.split(';').filter((s) => s.trim());
  statements.forEach((statement) => {
    if (statement.trim()) {
      connection.query(statement, (err) => {
        if (err) console.error('Schema creation error:', err.message);
      });
    }
  });
}

/**
 * Create SQLite schema
 */
function createSQLiteSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS discovered_videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_url TEXT,
      source_url_hash TEXT,
      file_url TEXT,
      file_url_hash TEXT UNIQUE,
      domain TEXT,
      title TEXT,
      raw_name TEXT,
      path TEXT,
      year TEXT,
      file_format TEXT,
      content_length INTEGER,
      size_formatted TEXT,
      duration_seconds REAL,
      duration_human TEXT,
      probe_method TEXT,
      bytes_downloaded INTEGER DEFAULT 0,
      meets_criteria INTEGER,
      language_code TEXT,
      languages TEXT,
      has_subtitles INTEGER DEFAULT 0,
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

    CREATE TABLE IF NOT EXISTS video_series (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      series_name TEXT NOT NULL,
      series_slug TEXT UNIQUE,
      total_episodes INTEGER DEFAULT 0,
      total_seasons INTEGER DEFAULT 0,
      discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS video_episodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      series_id INTEGER NOT NULL,
      video_id INTEGER NOT NULL,
      season_number INTEGER,
      episode_number INTEGER,
      episode_title TEXT,
      detected_pattern TEXT,
      FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES discovered_videos(id) ON DELETE CASCADE,
      UNIQUE(series_id, season_number, episode_number)
    );

    CREATE INDEX IF NOT EXISTS idx_videos_domain ON discovered_videos(domain);
    CREATE INDEX IF NOT EXISTS idx_source_url_hash ON discovered_videos(source_url_hash);
    CREATE INDEX IF NOT EXISTS idx_series_name ON video_series(series_name);
    CREATE INDEX IF NOT EXISTS idx_series_slug ON video_series(series_slug);
    CREATE INDEX IF NOT EXISTS idx_episodes_series ON video_episodes(series_id);
    CREATE INDEX IF NOT EXISTS idx_episodes_season ON video_episodes(season_number);
    CREATE INDEX IF NOT EXISTS idx_episodes_episode ON video_episodes(episode_number);
  `);
}

/**
 * Save discovered video to database
 */
function saveVideo(video) {
  if (!db) return null;

  try {
    if (dbType === 'mysql') {
      return saveVideoMySQL(video);
    } else {
      return saveVideoSQLite(video);
    }
  } catch (error) {
    console.error('Error saving video:', error.message);
    return null;
  }
}

/**
 * Save video to MySQL
 */
function saveVideoMySQL(video) {
  return new Promise((resolve, reject) => {
    const crypto = require('crypto');
    const fileUrlHash = crypto.createHash('sha256').update(video.url).digest('hex');
    const sourceUrlHash = video.discoveredFrom
      ? crypto.createHash('sha256').update(video.discoveredFrom).digest('hex')
      : null;

    const sql = `
      INSERT INTO discovered_videos
      (source_url, source_url_hash, file_url, file_url_hash, domain, title, raw_name, year, file_format, content_length, size_formatted,
       duration_seconds, duration_human, probe_method, bytes_downloaded, meets_criteria, language_code, languages, has_subtitles)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        size_formatted = VALUES(size_formatted),
        duration_seconds = VALUES(duration_seconds),
        duration_human = VALUES(duration_human),
        language_code = VALUES(language_code),
        languages = VALUES(languages),
        has_subtitles = VALUES(has_subtitles)
    `;

    const values = [
      video.discoveredFrom || '',
      sourceUrlHash,
      video.url,
      fileUrlHash,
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
      video.meetsCriteria !== undefined ? (video.meetsCriteria ? 1 : 0) : null,
      video.languageCode || null,
      video.languages || null,
      video.hasSubtitles !== undefined ? (video.hasSubtitles ? 1 : 0) : 0,
    ];

    db.query(sql, values, (err, result) => {
      if (err) {
        console.error('MySQL save error:', err.message);
        reject(err);
      } else {
        resolve(result.insertId);
      }
    });
  });
}

/**
 * Save video to SQLite
 */
function saveVideoSQLite(video) {
  const crypto = require('crypto');
  const fileUrlHash = crypto.createHash('sha256').update(video.url).digest('hex');
  const sourceUrlHash = video.discoveredFrom
    ? crypto.createHash('sha256').update(video.discoveredFrom).digest('hex')
    : null;

  const stmt = db.prepare(`
    INSERT OR REPLACE INTO discovered_videos
    (source_url, source_url_hash, file_url, file_url_hash, domain, title, raw_name, path, year, file_format, content_length, size_formatted,
     duration_seconds, duration_human, probe_method, bytes_downloaded, meets_criteria, language_code, languages, has_subtitles)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    video.discoveredFrom || '',
    sourceUrlHash,
    video.url,
    fileUrlHash,
    new URL(video.url).hostname,
    video.name || '',
    video.rawName || '',
    video.path || '',
    video.year || null,
    video.format || '',
    video.size || null,
    video.sizeFormatted || '',
    video.duration || null,
    video.durationHuman || null,
    video.probeMethod || null,
    video.bytesDownloaded || 0,
    video.meetsCriteria !== undefined ? (video.meetsCriteria ? 1 : 0) : null,
    video.languageCode || null,
    video.languages || null,
    video.hasSubtitles !== undefined ? (video.hasSubtitles ? 1 : 0) : 0
  );
  return result.lastInsertRowid;
}

/**
 * Save multiple videos
 */
async function saveVideos(videos) {
  if (!db || !videos.length) return 0;

  let saved = 0;
  for (const video of videos) {
    try {
      await saveVideo(video);
      saved++;
    } catch (error) {
      console.error('Error saving video:', error.message);
    }
  }
  return saved;
}

/**
 * Get all discovered videos
 */
function getVideos(options = {}) {
  if (!db) return [];

  try {
    if (dbType === 'mysql') {
      return getVideosMySQL(options);
    } else {
      return getVideosSQLite(options);
    }
  } catch (error) {
    console.error('Error fetching videos:', error.message);
    return [];
  }
}

/**
 * Build WHERE clause for filters
 */
function buildWhereClause(filters) {
  const conditions = [];
  const params = [];

  // Search filter (title or rawName)
  if (filters.search) {
    conditions.push('(v.title LIKE ? OR v.raw_name LIKE ?)');
    const searchTerm = `%${filters.search}%`;
    params.push(searchTerm, searchTerm);
  }

  // Content type filter
  if (filters.contentType === 'movie') {
    conditions.push('e.id IS NULL');
  } else if (filters.contentType === 'series') {
    conditions.push('e.id IS NOT NULL');
  }

  // Format filter
  if (filters.formats && filters.formats.length > 0) {
    const formatPlaceholders = filters.formats.map(() => '?').join(',');
    conditions.push(`v.file_format IN (${formatPlaceholders})`);
    params.push(...filters.formats);
  }

  // Year range filter
  if (filters.yearMin) {
    conditions.push('CAST(v.year AS UNSIGNED) >= ?');
    params.push(parseInt(filters.yearMin));
  }
  if (filters.yearMax) {
    conditions.push('CAST(v.year AS UNSIGNED) <= ?');
    params.push(parseInt(filters.yearMax));
  }

  // Duration range filter (in seconds)
  if (filters.durationMin) {
    conditions.push('v.duration_seconds >= ?');
    params.push(parseFloat(filters.durationMin));
  }
  if (filters.durationMax) {
    conditions.push('v.duration_seconds <= ?');
    params.push(parseFloat(filters.durationMax));
  }

  // Size range filter (in bytes)
  if (filters.sizeMin) {
    conditions.push('v.content_length >= ?');
    params.push(parseInt(filters.sizeMin));
  }
  if (filters.sizeMax) {
    conditions.push('v.content_length <= ?');
    params.push(parseInt(filters.sizeMax));
  }

  // Language filter
  if (filters.languages && filters.languages.length > 0) {
    const languageConditions = filters.languages.map(() => 'v.language_code = ? OR v.languages LIKE ?');
    conditions.push(`(${languageConditions.join(' OR ')})`);
    filters.languages.forEach(lang => {
      params.push(lang, `%${lang}%`);
    });
  }

  // Subtitles filter
  if (filters.hasSubtitles !== undefined) {
    conditions.push('v.has_subtitles = ?');
    params.push(filters.hasSubtitles ? 1 : 0);
  }

  // Quality filter
  if (filters.meetsCriteria !== undefined) {
    conditions.push('v.meets_criteria = ?');
    params.push(filters.meetsCriteria ? 1 : 0);
  }

  return { conditions, params };
}

/**
 * Build ORDER BY clause
 */
function buildOrderByClause(sortBy) {
  switch (sortBy) {
    case 'oldest':
      return 'v.discovered_at ASC';
    case 'title':
      return 'v.title ASC';
    case 'size':
      return 'v.content_length DESC';
    case 'duration':
      return 'v.duration_seconds DESC';
    case 'newest':
    default:
      return 'v.discovered_at DESC';
  }
}

/**
 * Get videos from MySQL
 */
function getVideosMySQL(options = {}) {
  return new Promise((resolve, reject) => {
    const limit = options.limit || 100;
    const offset = options.offset || 0;
    const filters = options.filters || {};

    // Build WHERE clause
    const { conditions, params } = buildWhereClause(filters);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Build ORDER BY clause
    const orderByClause = buildOrderByClause(filters.sortBy);

    const sql = `
      SELECT
        v.id,
        v.source_url as discoveredFrom,
        v.file_url as url,
        v.domain,
        v.title as name,
        v.raw_name as rawName,
        v.year,
        v.file_format as format,
        v.content_length as size,
        v.size_formatted as sizeFormatted,
        v.duration_seconds as duration,
        v.duration_human as durationHuman,
        v.probe_method as probeMethod,
        v.meets_criteria as meetsCriteria,
        v.language_code as languageCode,
        v.languages,
        v.has_subtitles as hasSubtitles,
        v.discovered_at as discoveredAt,
        v.tmdb_id as tmdbId,
        v.tmdb_poster_path as tmdbPosterPath,
        v.local_poster_path as local_poster_path,
        v.poster_status as posterStatus,
        CASE WHEN e.id IS NOT NULL THEN 1 ELSE 0 END as isSeries,
        e.season_number as seasonNumber,
        e.episode_number as episodeNumber,
        s.series_name as seriesName
      FROM discovered_videos v
      LEFT JOIN video_episodes e ON v.id = e.video_id
      LEFT JOIN video_series s ON e.series_id = s.id
      ${whereClause}
      ORDER BY ${orderByClause}
      LIMIT ? OFFSET ?
    `;

    db.query(sql, [...params, limit, offset], (err, results) => {
      if (err) {
        console.error('MySQL query error:', err.message);
        reject(err);
      } else {
        resolve(results);
      }
    });
  });
}

/**
 * Get videos from SQLite
 */
function getVideosSQLite(options = {}) {
  const limit = options.limit || 100;
  const offset = options.offset || 0;
  const filters = options.filters || {};

  // Build WHERE clause
  const { conditions, params } = buildWhereClause(filters);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Build ORDER BY clause
  const orderByClause = buildOrderByClause(filters.sortBy);

  const sql = `
    SELECT
      v.id,
      v.source_url as discoveredFrom,
      v.file_url as url,
      v.domain,
      v.title as name,
      v.raw_name as rawName,
      v.year,
      v.file_format as format,
      v.content_length as size,
      v.size_formatted as sizeFormatted,
      v.duration_seconds as duration,
      v.duration_human as durationHuman,
      v.probe_method as probeMethod,
      v.meets_criteria as meetsCriteria,
      v.language_code as languageCode,
      v.languages,
      v.has_subtitles as hasSubtitles,
      v.discovered_at as discoveredAt,
      v.tmdb_id as tmdbId,
      v.tmdb_poster_path as tmdbPosterPath,
      v.local_poster_path as local_poster_path,
      v.poster_status as posterStatus,
      CASE WHEN e.id IS NOT NULL THEN 1 ELSE 0 END as isSeries,
      e.season_number as seasonNumber,
      e.episode_number as episodeNumber,
      s.series_name as seriesName
    FROM discovered_videos v
    LEFT JOIN video_episodes e ON v.id = e.video_id
    LEFT JOIN video_series s ON e.series_id = s.id
    ${whereClause}
    ORDER BY ${orderByClause}
    LIMIT ? OFFSET ?
  `;

  const stmt = db.prepare(sql);
  return stmt.all(...params, limit, offset);
}

/**
 * Get total video count
 */
function getTotalVideoCount(options = {}) {
  if (!db) return 0;

  try {
    if (dbType === 'mysql') {
      return getTotalVideoCountMySQL(options);
    } else {
      return getTotalVideoCountSQLite(options);
    }
  } catch (error) {
    console.error('Error fetching video count:', error.message);
    return 0;
  }
}

/**
 * Get total count from MySQL
 */
function getTotalVideoCountMySQL(options = {}) {
  return new Promise((resolve) => {
    const filters = options.filters || {};
    const { conditions, params } = buildWhereClause(filters);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT COUNT(DISTINCT v.id) as count
      FROM discovered_videos v
      LEFT JOIN video_episodes e ON v.id = e.video_id
      LEFT JOIN video_series s ON e.series_id = s.id
      ${whereClause}
    `;

    db.query(sql, params, (err, results) => {
      if (err) {
        console.error('MySQL count query error:', err.message);
        resolve(0);
      } else {
        resolve(results[0].count);
      }
    });
  });
}

/**
 * Get total count from SQLite
 */
function getTotalVideoCountSQLite(options = {}) {
  const filters = options.filters || {};
  const { conditions, params } = buildWhereClause(filters);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT COUNT(DISTINCT v.id) as count
    FROM discovered_videos v
    LEFT JOIN video_episodes e ON v.id = e.video_id
    LEFT JOIN video_series s ON e.series_id = s.id
    ${whereClause}
  `;

  const stmt = db.prepare(sql);
  const result = stmt.get(...params);
  return result.count;
}

/**
 * Save crawl job
 */
function createCrawlJob(sourceUrl, jobType = 'http_crawl') {
  if (!db) return null;

  try {
    if (dbType === 'mysql') {
      return createCrawlJobMySQL(sourceUrl, jobType);
    } else {
      return createCrawlJobSQLite(sourceUrl, jobType);
    }
  } catch (error) {
    console.error('Error creating job:', error.message);
    return null;
  }
}

/**
 * Create job in MySQL
 */
function createCrawlJobMySQL(sourceUrl, jobType) {
  return new Promise((resolve) => {
    const sql = 'INSERT INTO crawl_jobs (source_url, job_type, status) VALUES (?, ?, ?)';
    db.query(sql, [sourceUrl, jobType, 'running'], (err, result) => {
      if (err) {
        console.error('MySQL job creation error:', err.message);
        resolve(null);
      } else {
        resolve(result.insertId);
      }
    });
  });
}

/**
 * Create job in SQLite
 */
function createCrawlJobSQLite(sourceUrl, jobType) {
  const stmt = db.prepare('INSERT INTO crawl_jobs (source_url, job_type, status) VALUES (?, ?, ?)');
  return stmt.run(sourceUrl, jobType, 'running').lastInsertRowid;
}

/**
 * Update crawl job
 */
function updateCrawlJob(jobId, data) {
  if (!db || !jobId) return false;

  try {
    if (dbType === 'mysql') {
      return updateCrawlJobMySQL(jobId, data);
    } else {
      return updateCrawlJobSQLite(jobId, data);
    }
  } catch (error) {
    console.error('Error updating job:', error.message);
    return false;
  }
}

/**
 * Update job in MySQL
 */
function updateCrawlJobMySQL(jobId, data) {
  return new Promise((resolve) => {
    const sql =
      'UPDATE crawl_jobs SET status = ?, pages_processed = ?, videos_found = ?, completed_at = NOW() WHERE id = ?';
    db.query(
      sql,
      [data.status || 'completed', data.pagesProcessed || 0, data.videosFound || 0, jobId],
      (err) => {
        if (err) {
          console.error('MySQL job update error:', err.message);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

/**
 * Update job in SQLite
 */
function updateCrawlJobSQLite(jobId, data) {
  const stmt = db.prepare(
    'UPDATE crawl_jobs SET status = ?, pages_processed = ?, videos_found = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?'
  );
  stmt.run(data.status || 'completed', data.pagesProcessed || 0, data.videosFound || 0, jobId);
  return true;
}

/**
 * Add crawl source
 */
function addSource(url, priority = 0, depthLimit = 5) {
  return null; // Not implemented yet
}

/**
 * Get crawl sources
 */
function getSources() {
  return []; // Not implemented yet
}

/**
 * Get crawl history
 */
function getCrawlHistory(limit = 10) {
  if (!db) return [];

  try {
    if (dbType === 'mysql') {
      return getCrawlHistoryMySQL(limit);
    } else {
      return getCrawlHistorySQLite(limit);
    }
  } catch (error) {
    console.error('Error fetching history:', error.message);
    return [];
  }
}

/**
 * Get history from MySQL
 */
function getCrawlHistoryMySQL(limit) {
  return new Promise((resolve) => {
    db.query(
      'SELECT * FROM crawl_jobs ORDER BY started_at DESC LIMIT ?',
      [limit],
      (err, results) => {
        if (err) {
          console.error('MySQL history query error:', err.message);
          resolve([]);
        } else {
          resolve(results);
        }
      }
    );
  });
}

/**
 * Get history from SQLite
 */
function getCrawlHistorySQLite(limit) {
  return db.prepare('SELECT * FROM crawl_jobs ORDER BY started_at DESC LIMIT ?').all(limit);
}

/**
 * Get all previously crawled page URL hashes
 * Returns a Set of hashes for quick lookup
 */
function getCrawledPageHashes() {
  if (!db) return new Set();

  try {
    if (dbType === 'mysql') {
      return getCrawledPageHashesMySQL();
    } else {
      return getCrawledPageHashesSQLite();
    }
  } catch (error) {
    console.error('Error fetching crawled page hashes:', error.message);
    return new Set();
  }
}

/**
 * Get crawled page hashes from MySQL
 */
function getCrawledPageHashesMySQL() {
  return new Promise((resolve) => {
    const sql = 'SELECT DISTINCT source_url_hash FROM discovered_videos WHERE source_url_hash IS NOT NULL';
    db.query(sql, (err, results) => {
      if (err) {
        console.error('MySQL crawled pages fetch error:', err.message);
        resolve(new Set());
      } else {
        const hashes = new Set(results.map(row => row.source_url_hash));
        resolve(hashes);
      }
    });
  });
}

/**
 * Get crawled page hashes from SQLite
 */
function getCrawledPageHashesSQLite() {
  const stmt = db.prepare('SELECT DISTINCT source_url_hash FROM discovered_videos WHERE source_url_hash IS NOT NULL');
  const results = stmt.all();
  return new Set(results.map(row => row.source_url_hash));
}

/**
 * Series-related functions
 */

/**
 * Find series by name
 */
async function findSeries(name) {
  if (!db) return null;
  try {
    if (dbType === 'mysql') {
      return await findSeriesMySQL(name);
    } else {
      return findSeriesSQLite(name);
    }
  } catch (error) {
    console.error('Error finding series:', error.message);
    return null;
  }
}

function findSeriesMySQL(name) {
  return new Promise((resolve, reject) => {
    db.query('SELECT * FROM video_series WHERE series_name = ?', [name], (err, results) => {
      if (err) {
        console.error('MySQL find series error:', err.message);
        reject(err);
      } else {
        resolve(results.length > 0 ? results[0] : null);
      }
    });
  });
}

function findSeriesSQLite(name) {
  const stmt = db.prepare('SELECT * FROM video_series WHERE series_name = ?');
  return stmt.get(name);
}

/**
 * Create a new series
 */
async function createSeries(data) {
  if (!db) return null;
  try {
    if (dbType === 'mysql') {
      return await createSeriesMySQL(data);
    } else {
      return createSeriesSQLite(data);
    }
  } catch (error) {
    console.error('Error creating series:', error.message);
    return null;
  }
}

function createSeriesMySQL(data) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO video_series (series_name, series_slug)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE series_name = VALUES(series_name)
    `;
    db.query(sql, [data.series_name, data.series_slug], (err, result) => {
      if (err) {
        console.error('MySQL create series error:', err.message);
        reject(err);
      } else {
        resolve(result.insertId);
      }
    });
  });
}

function createSeriesSQLite(data) {
  const stmt = db.prepare(`
    INSERT INTO video_series (series_name, series_slug)
    VALUES (?, ?)
    ON CONFLICT(series_slug) DO UPDATE SET series_name = excluded.series_name
  `);
  const result = stmt.run(data.series_name, data.series_slug);
  return result.lastInsertRowid;
}

/**
 * Create episode entry
 */
async function createEpisode(data) {
  if (!db) return null;
  try {
    if (dbType === 'mysql') {
      return await createEpisodeMySQL(data);
    } else {
      return createEpisodeSQLite(data);
    }
  } catch (error) {
    console.error('Error creating episode:', error.message);
    return null;
  }
}

function createEpisodeMySQL(data) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO video_episodes
      (series_id, video_id, season_number, episode_number, episode_title, detected_pattern,
       url, raw_name, size_formatted, duration_seconds, duration_human,
       language_code, languages, has_subtitles)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        episode_title = VALUES(episode_title),
        detected_pattern = VALUES(detected_pattern),
        url = VALUES(url),
        raw_name = VALUES(raw_name),
        size_formatted = VALUES(size_formatted),
        duration_seconds = VALUES(duration_seconds),
        duration_human = VALUES(duration_human),
        language_code = VALUES(language_code),
        languages = VALUES(languages),
        has_subtitles = VALUES(has_subtitles)
    `;
    db.query(
      sql,
      [
        data.series_id,
        data.video_id || null,
        data.season_number,
        data.episode_number,
        data.episode_title,
        data.detected_pattern,
        data.url || null,
        data.raw_name || null,
        data.size_formatted || null,
        data.duration_seconds || null,
        data.duration_human || null,
        data.language_code || null,
        data.languages || null,
        data.has_subtitles || 0,
      ],
      (err, result) => {
        if (err) {
          console.error('MySQL create episode error:', err.message);
          reject(err);
        } else {
          resolve(result.insertId);
        }
      }
    );
  });
}

function createEpisodeSQLite(data) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO video_episodes
    (series_id, video_id, season_number, episode_number, episode_title, detected_pattern)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.series_id,
    data.video_id,
    data.season_number,
    data.episode_number,
    data.episode_title,
    data.detected_pattern
  );
  return result.lastInsertRowid;
}

/**
 * Update series episode/season counts
 */
async function updateSeriesCounts(seriesId) {
  if (!db) return false;
  try {
    if (dbType === 'mysql') {
      return await updateSeriesCountsMySQL(seriesId);
    } else {
      return updateSeriesCountsSQLite(seriesId);
    }
  } catch (error) {
    console.error('Error updating series counts:', error.message);
    return false;
  }
}

function updateSeriesCountsMySQL(seriesId) {
  return new Promise((resolve, reject) => {
    const countSql = `
      SELECT
        COUNT(DISTINCT season_number) as totalSeasons,
        COUNT(*) as totalEpisodes
      FROM video_episodes
      WHERE series_id = ?
    `;
    db.query(countSql, [seriesId], (err, results) => {
      if (err) {
        console.error('MySQL count error:', err.message);
        reject(err);
        return;
      }

      const counts = results[0];
      const updateSql = `
        UPDATE video_series
        SET total_seasons = ?, total_episodes = ?
        WHERE id = ?
      `;
      db.query(updateSql, [counts.totalSeasons, counts.totalEpisodes, seriesId], (err) => {
        if (err) {
          console.error('MySQL update counts error:', err.message);
          reject(err);
        } else {
          resolve(true);
        }
      });
    });
  });
}

function updateSeriesCountsSQLite(seriesId) {
  const counts = db.prepare(`
    SELECT
      COUNT(DISTINCT season_number) as totalSeasons,
      COUNT(*) as totalEpisodes
    FROM video_episodes
    WHERE series_id = ?
  `).get(seriesId);

  db.prepare(`
    UPDATE video_series
    SET total_seasons = ?, total_episodes = ?
    WHERE id = ?
  `).run(counts.totalSeasons, counts.totalEpisodes, seriesId);

  return true;
}

/**
 * Get all series
 */
async function getAllSeries() {
  if (!db) return [];
  try {
    if (dbType === 'mysql') {
      return await getAllSeriesMySQL();
    } else {
      return getAllSeriesSQLite();
    }
  } catch (error) {
    console.error('Error fetching series:', error.message);
    return [];
  }
}

function getAllSeriesMySQL() {
  return new Promise((resolve, reject) => {
    db.query('SELECT * FROM video_series ORDER BY series_name ASC', (err, results) => {
      if (err) {
        console.error('MySQL get all series error:', err.message);
        reject(err);
      } else {
        resolve(results);
      }
    });
  });
}

function getAllSeriesSQLite() {
  const stmt = db.prepare('SELECT * FROM video_series ORDER BY series_name ASC');
  return stmt.all();
}

/**
 * Get series with episodes by slug
 */
async function getSeriesWithEpisodes(slug) {
  if (!db) return null;
  try {
    if (dbType === 'mysql') {
      return await getSeriesWithEpisodesMySQL(slug);
    } else {
      return getSeriesWithEpisodesSQLite(slug);
    }
  } catch (error) {
    console.error('Error fetching series with episodes:', error.message);
    return null;
  }
}

function getSeriesWithEpisodesMySQL(slug) {
  return new Promise((resolve, reject) => {
    // Get series info
    db.query('SELECT * FROM video_series WHERE series_slug = ?', [slug], (err, results) => {
      if (err) {
        console.error('MySQL get series error:', err.message);
        reject(err);
        return;
      }

      if (results.length === 0) {
        resolve(null);
        return;
      }

      const series = results[0];

      // Get all episodes with video details (now stored directly in video_episodes)
      const episodesSql = `
        SELECT
          ve.id,
          ve.series_id,
          ve.video_id,
          ve.season_number,
          ve.episode_number,
          ve.episode_title,
          ve.detected_pattern,
          ve.raw_name as rawName,
          ve.url,
          ve.size_formatted as sizeFormatted,
          ve.duration_seconds as duration,
          ve.duration_human as durationHuman,
          ve.language_code as languageCode,
          ve.languages,
          ve.has_subtitles as hasSubtitles
        FROM video_episodes ve
        WHERE ve.series_id = ?
        ORDER BY ve.season_number, ve.episode_number
      `;

      db.query(episodesSql, [series.id], (err, episodes) => {
        if (err) {
          console.error('MySQL get episodes error:', err.message);
          reject(err);
          return;
        }

        // Group by season
        const seasons = {};
        episodes.forEach((ep) => {
          if (!seasons[ep.season_number]) {
            seasons[ep.season_number] = { number: ep.season_number, episodes: [] };
          }
          seasons[ep.season_number].episodes.push(ep);
        });

        resolve({
          ...series,
          seasons: Object.values(seasons),
        });
      });
    });
  });
}

function getSeriesWithEpisodesSQLite(slug) {
  // Get series info
  const series = db.prepare('SELECT * FROM video_series WHERE series_slug = ?').get(slug);
  if (!series) return null;

  // Get all episodes with video details (now stored directly in video_episodes)
  const episodes = db
    .prepare(
      `
      SELECT
        ve.id,
        ve.series_id,
        ve.video_id,
        ve.season_number,
        ve.episode_number,
        ve.episode_title,
        ve.detected_pattern,
        ve.raw_name as rawName,
        ve.url,
        ve.size_formatted as sizeFormatted,
        ve.duration_seconds as duration,
        ve.duration_human as durationHuman,
        ve.language_code as languageCode,
        ve.languages,
        ve.has_subtitles as hasSubtitles
      FROM video_episodes ve
      WHERE ve.series_id = ?
      ORDER BY ve.season_number, ve.episode_number
    `
    )
    .all(series.id);

  // Group by season
  const seasons = {};
  episodes.forEach((ep) => {
    if (!seasons[ep.season_number]) {
      seasons[ep.season_number] = { number: ep.season_number, episodes: [] };
    }
    seasons[ep.season_number].episodes.push(ep);
  });

  return {
    ...series,
    seasons: Object.values(seasons),
  };
}

/**
 * Get videos without posters
 */
function getVideosWithoutPosters(limit = 100) {
  if (!db) return [];

  try {
    if (dbType === 'mysql') {
      return getVideosWithoutPostersMySQL(limit);
    } else {
      return getVideosWithoutPostersSQLite(limit);
    }
  } catch (error) {
    console.error('Error fetching videos without posters:', error.message);
    return [];
  }
}

/**
 * Get videos without posters from MySQL
 */
function getVideosWithoutPostersMySQL(limit) {
  return new Promise((resolve) => {
    const sql = `
      SELECT id, title, raw_name, year, file_url
      FROM discovered_videos
      WHERE (local_poster_path IS NULL OR local_poster_path = '')
        AND poster_status NOT IN ('failed', 'unavailable')
      ORDER BY discovered_at DESC
      LIMIT ?
    `;

    db.query(sql, [limit], (err, results) => {
      if (err) {
        console.error('MySQL query error:', err.message);
        resolve([]);
      } else {
        resolve(results);
      }
    });
  });
}

/**
 * Get videos without posters from SQLite
 */
function getVideosWithoutPostersSQLite(limit) {
  const stmt = db.prepare(`
    SELECT id, title, raw_name, year, file_url
    FROM discovered_videos
    WHERE (local_poster_path IS NULL OR local_poster_path = '')
      AND poster_status NOT IN ('failed', 'unavailable')
    ORDER BY discovered_at DESC
    LIMIT ?
  `);

  return stmt.all(limit);
}

/**
 * Update video poster
 */
function updateVideoPoster(videoId, posterData) {
  if (!db || !videoId) return false;

  try {
    if (dbType === 'mysql') {
      return updateVideoPosterMySQL(videoId, posterData);
    } else {
      return updateVideoPosterSQLite(videoId, posterData);
    }
  } catch (error) {
    console.error('Error updating video poster:', error.message);
    return false;
  }
}

/**
 * Update video poster in MySQL
 */
function updateVideoPosterMySQL(videoId, posterData) {
  return new Promise((resolve) => {
    const sql = `
      UPDATE discovered_videos
      SET tmdb_id = ?,
          tmdb_poster_path = ?,
          local_poster_path = ?,
          poster_status = ?,
          poster_downloaded_at = NOW()
      WHERE id = ?
    `;

    db.query(
      sql,
      [posterData.tmdb_id, posterData.tmdb_poster_path || null, posterData.local_poster_path, posterData.poster_status || 'downloaded', videoId],
      (err) => {
        if (err) {
          console.error('MySQL poster update error:', err.message);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

/**
 * Update video poster in SQLite
 */
function updateVideoPosterSQLite(videoId, posterData) {
  const stmt = db.prepare(`
    UPDATE discovered_videos
    SET tmdb_id = ?,
        tmdb_poster_path = ?,
        local_poster_path = ?,
        poster_status = ?,
        poster_downloaded_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(
    posterData.tmdb_id,
    posterData.tmdb_poster_path || null,
    posterData.local_poster_path,
    posterData.poster_status || 'downloaded',
    videoId
  );

  return true;
}

/**
 * Update series poster
 */
function updateSeriesPoster(seriesId, posterData) {
  if (!db || !seriesId) return false;

  try {
    if (dbType === 'mysql') {
      return updateSeriesPosterMySQL(seriesId, posterData);
    } else {
      return updateSeriesPosterSQLite(seriesId, posterData);
    }
  } catch (error) {
    console.error('Error updating series poster:', error.message);
    return false;
  }
}

/**
 * Update series poster in MySQL
 */
function updateSeriesPosterMySQL(seriesId, posterData) {
  return new Promise((resolve) => {
    const sql = `
      UPDATE video_series
      SET tmdb_id = ?,
          local_poster_path = ?,
          backdrop_path = ?,
          poster_status = ?,
          poster_downloaded_at = NOW()
      WHERE id = ?
    `;

    db.query(
      sql,
      [
        posterData.tmdb_id,
        posterData.local_poster_path,
        posterData.backdrop_path || null,
        posterData.poster_status || 'downloaded',
        seriesId,
      ],
      (err) => {
        if (err) {
          console.error('MySQL series poster update error:', err.message);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

/**
 * Update series poster in SQLite
 */
function updateSeriesPosterSQLite(seriesId, posterData) {
  const stmt = db.prepare(`
    UPDATE video_series
    SET tmdb_id = ?,
        local_poster_path = ?,
        backdrop_path = ?,
        poster_status = ?,
        poster_downloaded_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(
    posterData.tmdb_id,
    posterData.local_poster_path,
    posterData.backdrop_path || null,
    posterData.poster_status || 'downloaded',
    seriesId
  );

  return true;
}

/**
 * Reset poster status for failed/unavailable videos to allow retry
 */
function resetPosterStatus(includeUnavailable = false) {
  if (!db) return 0;

  try {
    if (dbType === 'mysql') {
      return resetPosterStatusMySQL(includeUnavailable);
    } else {
      return resetPosterStatusSQLite(includeUnavailable);
    }
  } catch (error) {
    console.error('Error resetting poster status:', error.message);
    return 0;
  }
}

/**
 * Reset poster status in MySQL
 */
function resetPosterStatusMySQL(includeUnavailable) {
  return new Promise((resolve) => {
    const statuses = includeUnavailable ? ['failed', 'unavailable'] : ['failed'];
    const placeholders = statuses.map(() => '?').join(',');

    const sql = `
      UPDATE discovered_videos
      SET poster_status = 'pending'
      WHERE poster_status IN (${placeholders})
    `;

    db.query(sql, statuses, (err, result) => {
      if (err) {
        console.error('MySQL reset poster status error:', err.message);
        resolve(0);
      } else {
        resolve(result.affectedRows || 0);
      }
    });
  });
}

/**
 * Reset poster status in SQLite
 */
function resetPosterStatusSQLite(includeUnavailable) {
  const statuses = includeUnavailable ? ['failed', 'unavailable'] : ['failed'];
  const placeholders = statuses.map(() => '?').join(',');

  const stmt = db.prepare(`
    UPDATE discovered_videos
    SET poster_status = 'pending'
    WHERE poster_status IN (${placeholders})
  `);

  const result = stmt.run(...statuses);
  return result.changes || 0;
}

module.exports = {
  initDatabase,
  saveVideo,
  saveVideos,
  getVideos,
  getTotalVideoCount,
  createCrawlJob,
  updateCrawlJob,
  addSource,
  getSources,
  getCrawlHistory,
  getCrawledPageHashes,
  // Series functions
  findSeries,
  createSeries,
  createEpisode,
  updateSeriesCounts,
  getAllSeries,
  getSeriesWithEpisodes,
  // Poster functions
  getVideosWithoutPosters,
  updateVideoPoster,
  updateSeriesPoster,
  resetPosterStatus,
};

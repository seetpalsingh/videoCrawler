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
      status VARCHAR(20) DEFAULT 'pending',
      discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_domain (domain),
      INDEX idx_status (status),
      INDEX idx_discovered (discovered_at),
      INDEX idx_source_url_hash (source_url_hash)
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
    CREATE INDEX IF NOT EXISTS idx_source_url_hash ON discovered_videos(source_url_hash);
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
       duration_seconds, duration_human, probe_method, bytes_downloaded, meets_criteria)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        size_formatted = VALUES(size_formatted),
        duration_seconds = VALUES(duration_seconds),
        duration_human = VALUES(duration_human)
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
    (source_url, source_url_hash, file_url, file_url_hash, domain, title, raw_name, year, file_format, content_length, size_formatted,
     duration_seconds, duration_human, probe_method, bytes_downloaded, meets_criteria)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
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
    video.meetsCriteria !== undefined ? (video.meetsCriteria ? 1 : 0) : null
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
 * Get videos from MySQL
 */
function getVideosMySQL(options = {}) {
  return new Promise((resolve, reject) => {
    const limit = options.limit || 100;
    const offset = options.offset || 0;

    const sql = `
      SELECT id, source_url as discoveredFrom, file_url as url, domain,
        title as name, raw_name as rawName, year,
        file_format as format, content_length as size,
        size_formatted as sizeFormatted, duration_seconds as duration,
        duration_human as durationHuman, probe_method as probeMethod,
        meets_criteria as meetsCriteria, discovered_at as discoveredAt
      FROM discovered_videos ORDER BY discovered_at DESC LIMIT ? OFFSET ?
    `;

    db.query(sql, [limit, offset], (err, results) => {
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

module.exports = {
  initDatabase,
  saveVideo,
  saveVideos,
  getVideos,
  createCrawlJob,
  updateCrawlJob,
  addSource,
  getSources,
  getCrawlHistory,
  getCrawledPageHashes,
};

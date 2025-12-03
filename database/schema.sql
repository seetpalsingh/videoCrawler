-- Video Crawler Database Schema
-- Last Updated: 2025-11-28
-- Purpose: Complete database schema for video crawler with TMDB poster integration

CREATE DATABASE IF NOT EXISTS video_crawler;
USE video_crawler;

-- ============================================================================
-- CRAWL MANAGEMENT TABLES
-- ============================================================================

-- Crawl sources: URLs to crawl
-- Purpose: Store FTP/HTTP URLs that should be crawled for videos
-- Related: crawl_jobs (one source can have many jobs)
CREATE TABLE IF NOT EXISTS crawl_sources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    url TEXT NOT NULL,                          -- Full FTP/HTTP URL
    url_hash VARCHAR(64) UNIQUE,                -- MD5 hash for duplicate detection
    domain VARCHAR(255),                        -- Extracted domain name
    enabled TINYINT(1) DEFAULT 1,               -- 1 = active, 0 = disabled
    priority INT DEFAULT 0,                     -- Higher = crawled first
    depth_limit INT DEFAULT 5,                  -- Maximum directory depth
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_crawled_at TIMESTAMP NULL,             -- Last successful crawl
    INDEX idx_domain (domain),
    INDEX idx_enabled (enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Crawl jobs history
-- Purpose: Track individual crawl job executions
-- Related: crawl_sources, discovered_videos
CREATE TABLE IF NOT EXISTS crawl_jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_url TEXT,                            -- URL that was crawled
    job_type VARCHAR(50),                       -- 'ftp', 'http', 'manual'
    status VARCHAR(20) DEFAULT 'pending',       -- 'pending', 'running', 'completed', 'failed'
    pages_processed INT DEFAULT 0,              -- Number of pages/directories processed
    videos_found INT DEFAULT 0,                 -- Number of videos discovered
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,                -- When job finished
    INDEX idx_status (status),
    INDEX idx_started (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Crawled pages tracking
-- Purpose: Track which pages have been crawled to prevent duplicates
-- Related: crawl_jobs
CREATE TABLE IF NOT EXISTS crawled_pages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    url TEXT NOT NULL,                          -- Full page URL
    url_hash VARCHAR(64) UNIQUE,                -- MD5 hash for quick lookup
    job_id INT,                                 -- Which crawl job found this page
    crawled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    videos_found INT DEFAULT 0,                 -- Videos found on this page
    INDEX idx_url_hash (url_hash),
    INDEX idx_job_id (job_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- VIDEO DISCOVERY TABLES
-- ============================================================================

-- Discovered videos
-- Purpose: Store all discovered video files with metadata and TMDB poster info
-- Related: video_series (series are grouped from individual videos)
CREATE TABLE IF NOT EXISTS discovered_videos (
    id INT AUTO_INCREMENT PRIMARY KEY,

    -- Source Information
    source_url TEXT,                            -- Page/directory where video was found
    source_url_hash VARCHAR(64),                -- Hash for grouping
    file_url TEXT,                              -- Direct video file URL
    file_url_hash VARCHAR(64) UNIQUE,           -- Hash for duplicate detection
    domain VARCHAR(255),                        -- Source domain

    -- Video Metadata
    title VARCHAR(500),                         -- Parsed title (cleaned)
    raw_name VARCHAR(500),                      -- Original filename
    year VARCHAR(10),                           -- Release year (if detected)
    file_format VARCHAR(20),                    -- mp4, mkv, avi, etc.

    -- File Size Information
    content_length BIGINT,                      -- Size in bytes
    size_formatted VARCHAR(50),                 -- Human-readable (e.g., "1.2 GB")

    -- Duration Information
    duration_seconds DECIMAL(10,2),             -- Duration in seconds
    duration_human VARCHAR(50),                 -- Human-readable (e.g., "1h 45m")
    probe_method VARCHAR(50),                   -- How duration was detected
    bytes_downloaded INT DEFAULT 0,             -- Bytes sampled for probe

    -- TMDB Poster Integration (Added: 2025-11-28, Updated: 2025-12-03)
    tmdb_id VARCHAR(50),                        -- The Movie Database ID
    tmdb_poster_path VARCHAR(500),              -- TMDB poster path for fallback (e.g., /abc123.jpg)
    local_poster_path VARCHAR(500),             -- Path to local poster (e.g., /posters/movies/123_456.jpg)
    poster_status VARCHAR(50) DEFAULT 'pending',-- 'pending', 'downloaded', 'failed', 'unavailable'
    poster_downloaded_at DATETIME,              -- When poster was downloaded

    -- Status
    meets_criteria TINYINT(1),                  -- 1 = matches quality criteria
    status VARCHAR(20) DEFAULT 'pending',       -- 'pending', 'processing', 'completed'
    discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Indexes
    INDEX idx_domain (domain),
    INDEX idx_status (status),
    INDEX idx_discovered (discovered_at),
    INDEX idx_source_url_hash (source_url_hash),
    INDEX idx_tmdb_id (tmdb_id),                -- For TMDB lookups
    INDEX idx_poster_status (poster_status)     -- For poster batch processing
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Video series (TV Shows)
-- Purpose: Group individual episodes into series with TMDB metadata
-- Related: discovered_videos (one series has many episodes)
CREATE TABLE IF NOT EXISTS video_series (
    id INT AUTO_INCREMENT PRIMARY KEY,

    -- Series Identification
    series_name VARCHAR(500) NOT NULL,          -- Clean series name (e.g., "Breaking Bad")
    series_hash VARCHAR(64) UNIQUE,             -- Hash for duplicate detection

    -- Episode Information
    total_episodes INT DEFAULT 0,               -- Count of discovered episodes
    seasons JSON,                               -- Array of season numbers found
    episodes JSON,                              -- Detailed episode information

    -- TMDB Integration (Added: 2025-11-28, Updated: 2025-12-03)
    tmdb_id VARCHAR(50),                        -- The Movie Database TV Series ID
    tmdb_poster_path VARCHAR(500),              -- TMDB poster path for fallback
    local_poster_path VARCHAR(500),             -- Local poster path
    backdrop_path VARCHAR(500),                 -- Local backdrop/banner path
    poster_status VARCHAR(50) DEFAULT 'pending',-- 'pending', 'downloaded', 'failed', 'unavailable'
    poster_downloaded_at DATETIME,              -- When poster was downloaded

    -- Metadata
    first_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- Indexes
    INDEX idx_series_hash (series_hash),
    INDEX idx_series_name (series_name),
    INDEX idx_tmdb_id (tmdb_id),
    INDEX idx_poster_status (poster_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- FTP SERVER TRACKING
-- ============================================================================

-- FTP servers discovered
-- Purpose: Track discovered FTP servers and their status
-- Related: crawl_sources
CREATE TABLE IF NOT EXISTS ftp_servers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    host VARCHAR(191) NOT NULL UNIQUE,          -- FTP hostname (191 for UTF8MB4 index limit)
    port INT DEFAULT 21,                        -- FTP port
    anonymous_allowed TINYINT(1) DEFAULT 0,     -- 1 = allows anonymous login
    last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    videos_count INT DEFAULT 0,                 -- Total videos found on this server
    status VARCHAR(20) DEFAULT 'active',        -- 'active', 'down', 'blocked'
    error_message TEXT,                         -- Last error if any
    INDEX idx_host (host),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- NOTES AND USAGE
-- ============================================================================

-- Poster Status Values:
--   'pending'     - Poster not yet fetched
--   'downloaded'  - Poster successfully downloaded to local storage
--   'failed'      - Download failed (network error, file error)
--   'unavailable' - No poster found on TMDB (prevents infinite retries)

-- TMDB Integration:
--   - Posters stored locally in: public/posters/movies/ and public/posters/series/
--   - Filename format: {videoId}_{tmdbId}.jpg
--   - Accessed via URL: http://localhost:3000/posters/movies/123_456.jpg
--   - Auto-download triggers: crawl completion, stream end, client disconnect
--   - See: AUTO_POSTER_DOWNLOAD_README.md and POSTER_SYSTEM_README.md

-- Database Type Support:
--   - This schema is for MySQL
--   - SQLite version uses same structure with minor type adjustments
--   - See: services/database.js for dual database wrapper functions

-- Migration Scripts:
--   - migrate-add-poster-columns.js - Adds TMDB poster columns to existing tables
--   - Additional migrations may exist for other features

-- Related Documentation:
--   - VIDEO_CRAWLER_PROJECT_PLAN.md - Complete project architecture
--   - POSTER_SYSTEM_README.md - Poster download system details
--   - AUTO_POSTER_DOWNLOAD_README.md - Automatic poster download guide
--   - .claude/project-checklist.md - Documentation maintenance checklist

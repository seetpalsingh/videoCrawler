-- Video Crawler Database Schema

CREATE DATABASE IF NOT EXISTS video_crawler;
USE video_crawler;

-- Crawl sources: URLs to crawl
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

-- Discovered videos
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

-- Crawl jobs history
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

-- FTP servers discovered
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

-- Video Crawler Database Schema

CREATE DATABASE IF NOT EXISTS video_crawler;
USE video_crawler;

-- Crawl sources: URLs to crawl
CREATE TABLE IF NOT EXISTS crawl_sources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    url VARCHAR(2048) NOT NULL,
    domain VARCHAR(255) NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,
    priority INT DEFAULT 0,
    depth_limit INT DEFAULT 5,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_crawled_at TIMESTAMP NULL,
    UNIQUE KEY unique_url (url(500)),
    INDEX idx_domain (domain),
    INDEX idx_enabled (enabled),
    INDEX idx_priority (priority DESC)
);

-- Discovered videos
CREATE TABLE IF NOT EXISTS discovered_videos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_url VARCHAR(2048) NOT NULL COMMENT 'Page where video was found',
    file_url VARCHAR(2048) NOT NULL,
    domain VARCHAR(255) NOT NULL,
    title VARCHAR(500),
    year INT,
    file_format VARCHAR(20),
    content_type VARCHAR(100),
    content_length BIGINT COMMENT 'File size in bytes',
    size_formatted VARCHAR(50),
    duration_seconds INT COMMENT 'Video duration in seconds',
    duration_human VARCHAR(50),
    probing_method ENUM('ffprobe_url', 'ffprobe_partial', 'head_only', 'failed') DEFAULT 'head_only',
    bytes_downloaded INT DEFAULT 0,
    discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status ENUM('pending', 'verified', 'failed') DEFAULT 'pending',
    error_message TEXT,
    UNIQUE KEY unique_file_url (file_url(500)),
    INDEX idx_domain (domain),
    INDEX idx_size (content_length),
    INDEX idx_duration (duration_seconds),
    INDEX idx_discovered (discovered_at),
    INDEX idx_status (status)
);

-- Crawl jobs history
CREATE TABLE IF NOT EXISTS crawl_jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_type ENUM('http_crawl', 'ftp_scan') DEFAULT 'http_crawl',
    source_url VARCHAR(2048),
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    status ENUM('running', 'completed', 'failed') DEFAULT 'running',
    pages_processed INT DEFAULT 0,
    videos_found INT DEFAULT 0,
    errors_count INT DEFAULT 0,
    INDEX idx_status (status),
    INDEX idx_started (started_at),
    INDEX idx_type (job_type)
);

-- FTP servers discovered
CREATE TABLE IF NOT EXISTS ftp_servers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    host VARCHAR(255) NOT NULL UNIQUE,
    port INT DEFAULT 21,
    anonymous_allowed BOOLEAN DEFAULT FALSE,
    last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    videos_count INT DEFAULT 0,
    status ENUM('active', 'inactive', 'error') DEFAULT 'active',
    error_message TEXT,
    INDEX idx_host (host),
    INDEX idx_anonymous (anonymous_allowed),
    INDEX idx_status (status)
);

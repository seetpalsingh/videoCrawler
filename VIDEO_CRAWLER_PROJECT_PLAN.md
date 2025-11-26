# Video Crawler Project Plan

## Executive Summary

### Project Goal
Build a production-ready Node.js web crawler that discovers video files on the web meeting specific criteria:
- **File size**: ≥ 500 MB
- **Duration**: 2-4 hours (7200-14400 seconds)
- **Output**: MySQL database with structured metadata
- **Scope**: Crawl from provided URL list (not entire web)
- **UI**: Web interface for management and monitoring
- **Automation**: Cron-based scheduling
- **Bonus**: FTP server discovery with anonymous access

### Key Requirements

| Requirement | Specification |
|-------------|---------------|
| Output Storage | **MySQL database** (not files) |
| Crawl Scope | **Provided URL list** (file or DB) |
| robots.txt | **Ignore** (controlled environment) |
| Download Limit | **Max 2MB** for probing |
| Legal/Ethics | **Not required** this phase |
| Execution | **Cron-based** scheduling |
| UI | **Web interface** (Vue 3) |
| FTP Discovery | **Anonymous FTP scanner** |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Web UI (Vue 3 + Tailwind)                │
│  • Add/manage crawl sources                                  │
│  • View discovered videos                                    │
│  • Trigger manual crawls                                     │
│  • FTP scanner controls                                      │
│  • Cron schedule configuration                               │
└──────────────────────┬──────────────────────────────────────┘
                       │ REST API
┌──────────────────────▼──────────────────────────────────────┐
│                   API Server (NestJS)                        │
│  • CRUD endpoints for sources/videos/jobs                    │
│  • Crawler job triggers                                      │
│  • FTP scanner triggers                                      │
│  • Scheduler configuration                                   │
└──────────────────────┬──────────────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────────────┐
│                  Crawler Engine (Node.js)                    │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Link Manager: Read sources from DB, queue processing  │ │
│  ├────────────────────────────────────────────────────────┤ │
│  │ HTTP Crawler: Extract video links (Cheerio)           │ │
│  ├────────────────────────────────────────────────────────┤ │
│  │ FTP Scanner: Discover anonymous FTP servers            │ │
│  ├────────────────────────────────────────────────────────┤ │
│  │ Prober: HEAD + Range requests (max 2MB)               │ │
│  ├────────────────────────────────────────────────────────┤ │
│  │ FFprobe: Duration detection from partial files         │ │
│  ├────────────────────────────────────────────────────────┤ │
│  │ Result Writer: Save to MySQL                           │ │
│  └────────────────────────────────────────────────────────┘ │
└──────────────────────┬──────────────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────────────┐
│                   MySQL Database 8.4                         │
│  • crawl_sources: URLs to crawl                             │
│  • discovered_videos: Found video files                      │
│  • crawl_jobs: Job history and status                       │
│  • ftp_servers: Discovered FTP servers                      │
│  • crawl_queue: In-progress queue                           │
│  • scheduler_config: Cron configuration                     │
└─────────────────────────────────────────────────────────────┘
                       ▲
┌──────────────────────┴──────────────────────────────────────┐
│              Cron Scheduler (node-cron)                      │
│  • HTTP crawl schedule (default: daily 2 AM)                │
│  • FTP scan schedule (default: weekly Sunday 3 AM)          │
└─────────────────────────────────────────────────────────────┘
```

---

## Database Schema (MySQL)

### Table: `crawl_sources`
Stores URLs/domains to crawl

```sql
CREATE TABLE crawl_sources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    url VARCHAR(2048) NOT NULL UNIQUE,
    domain VARCHAR(255) NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,
    priority INT DEFAULT 0 COMMENT 'Higher priority crawled first',
    depth_limit INT DEFAULT 2 COMMENT 'Max crawl depth from this source',
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_crawled_at TIMESTAMP NULL,
    INDEX idx_domain (domain),
    INDEX idx_enabled (enabled),
    INDEX idx_priority (priority DESC)
);
```

### Table: `discovered_videos`
Stores found video files

```sql
CREATE TABLE discovered_videos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_url VARCHAR(2048) NOT NULL COMMENT 'Page where video was found',
    file_url VARCHAR(2048) NOT NULL UNIQUE,
    domain VARCHAR(255) NOT NULL,
    content_type VARCHAR(100),
    content_length BIGINT COMMENT 'File size in bytes',
    duration_seconds INT COMMENT 'Video duration in seconds',
    duration_human VARCHAR(50) COMMENT 'e.g., 2h 15m 30s',
    probing_method ENUM('ffprobe_url', 'ffprobe_partial', 'head_only', 'failed') DEFAULT 'head_only',
    bytes_downloaded INT DEFAULT 0 COMMENT 'Bytes used for probing (max 2MB)',
    ffprobe_output JSON COMMENT 'Full ffprobe metadata',
    discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status ENUM('pending', 'verified', 'failed') DEFAULT 'pending',
    error_message TEXT,
    INDEX idx_domain (domain),
    INDEX idx_size (content_length),
    INDEX idx_duration (duration_seconds),
    INDEX idx_discovered (discovered_at),
    INDEX idx_status (status)
);
```

### Table: `crawl_jobs`
Track crawl execution history

```sql
CREATE TABLE crawl_jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_type ENUM('http_crawl', 'ftp_scan') DEFAULT 'http_crawl',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    status ENUM('running', 'completed', 'failed') DEFAULT 'running',
    pages_processed INT DEFAULT 0,
    videos_found INT DEFAULT 0,
    errors_count INT DEFAULT 0,
    config JSON COMMENT 'Job configuration snapshot',
    INDEX idx_status (status),
    INDEX idx_started (started_at),
    INDEX idx_type (job_type)
);
```

### Table: `ftp_servers`
Discovered anonymous FTP servers

```sql
CREATE TABLE ftp_servers (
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
```

### Table: `crawl_queue`
In-progress crawl queue

```sql
CREATE TABLE crawl_queue (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id INT NOT NULL,
    url VARCHAR(2048) NOT NULL,
    depth INT DEFAULT 0,
    status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP NULL,
    FOREIGN KEY (job_id) REFERENCES crawl_jobs(id) ON DELETE CASCADE,
    INDEX idx_status (status),
    INDEX idx_job (job_id)
);
```

### Table: `scheduler_config`
Cron schedule configuration

```sql
CREATE TABLE scheduler_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    crawl_schedule VARCHAR(50) DEFAULT '0 2 * * *' COMMENT 'Cron expression',
    ftp_scan_schedule VARCHAR(50) DEFAULT '0 3 * * 0' COMMENT 'Cron expression',
    enabled BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

---

## Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Backend API** | NestJS + TypeScript | REST API server |
| **Frontend UI** | Vue 3 + Composition API | Web interface |
| **Styling** | Tailwind CSS 3.x | UI styling |
| **Database** | MySQL 8.4 | Data persistence |
| **ORM** | TypeORM | Database abstraction |
| **HTTP Client** | Axios | HTTP requests |
| **HTML Parser** | Cheerio | Link extraction |
| **Media Probe** | ffprobe-static + fluent-ffmpeg | Video metadata |
| **FTP Client** | basic-ftp | FTP operations |
| **Cron** | node-cron | Job scheduling |
| **Concurrency** | p-limit | Rate limiting |
| **CLI** | yargs | Command-line interface |
| **State Management** | Pinia | Vue state |
| **Routing** | Vue Router 4 | Frontend routing |

---

## Component Specifications

### 1. Link Manager

**Purpose**: Manage source URLs to crawl

**Features**:
- Read from `crawl_sources` table
- Support file import (CSV/TXT)
- Deduplication by URL
- Priority-based queuing
- Enable/disable sources

**API Endpoints**:
```typescript
POST   /api/v1/crawler/sources          // Add new source
GET    /api/v1/crawler/sources          // List all sources
PUT    /api/v1/crawler/sources/:id      // Update source
DELETE /api/v1/crawler/sources/:id      // Remove source
POST   /api/v1/crawler/sources/import   // Bulk import from file
```

**Example Request**:
```json
POST /api/v1/crawler/sources
{
  "url": "https://example.com/videos",
  "priority": 10,
  "depthLimit": 3,
  "enabled": true
}
```

---

### 2. HTTP Crawler

**Purpose**: Extract video links from provided URLs

**Algorithm**:
1. Fetch page HTML (ignore robots.txt)
2. Extract links from: `<a>`, `<video>`, `<source>`, `<link>` tags
3. Filter by video extensions
4. Normalize URLs
5. Deduplicate
6. Queue for probing

**Video Extensions**:
```
.mp4, .mkv, .webm, .mov, .avi, .m4v, .mpg, .mpeg, .ogv, .flv, .wmv
```

**Configuration**:
```typescript
{
  concurrency: 5,              // Max parallel requests
  perHostConcurrency: 2,       // Max per domain
  requestDelay: 500,           // ms between requests
  timeout: 10000,              // Request timeout
  maxDepth: 3,                 // Max crawl depth
  maxPagesPerJob: 10000,       // Safety limit
  userAgent: 'VideoCrawler/1.0',
  respectRobotsTxt: false      // Per requirement
}
```

**Code Example**:
```typescript
class CrawlerEngine {
  async crawlPage(url: string, depth: number): Promise<string[]> {
    const response = await axios.get(url, {
      timeout: 10000,
      headers: { 'User-Agent': this.config.userAgent },
    });

    const $ = cheerio.load(response.data);
    const links: string[] = [];

    // Extract video links
    $('a[href], video source[src], video[src], link[href]').each((_, el) => {
      const href = $(el).attr('href') || $(el).attr('src');
      if (href && this.isVideoCandidate(href)) {
        links.push(new URL(href, url).href);
      }
    });

    return links;
  }

  isVideoCandidate(url: string): boolean {
    return /\.(mp4|mkv|webm|mov|avi|m4v|mpg|mpeg|ogv)$/i.test(url);
  }
}
```

---

### 3. Prober Module

**Purpose**: Verify file size and duration WITHOUT downloading >2MB

**Strategy**:

**Step 1: HEAD Request**
```typescript
const headResponse = await axios.head(url);
const contentLength = parseInt(headResponse.headers['content-length']);

if (contentLength < 500_000_000) {
  return { skip: true, reason: 'File too small (<500MB)' };
}
```

**Step 2: Partial Download (MAX 2MB)**
```typescript
const MAX_PROBE_BYTES = 2 * 1024 * 1024; // 2MB hard limit
const START_CHUNK = 1.5 * 1024 * 1024;   // 1.5MB from start
const END_CHUNK = 0.5 * 1024 * 1024;     // 500KB from end

// Fetch start chunk
const startData = await fetchBytes(url, 0, START_CHUNK - 1);

// Fetch end chunk (metadata often at end)
const endData = await fetchBytes(url, -END_CHUNK);

// Total downloaded: 2MB max
const totalBytes = startData.length + endData.length;
```

**Step 3: Run FFprobe**
```typescript
const tempFile = `/tmp/probe_${Date.now()}.part`;
fs.writeFileSync(tempFile, Buffer.concat([startData, endData]));

try {
  const metadata = await runFFprobe(tempFile);
  const duration = metadata.format.duration;

  if (duration >= 7200 && duration <= 14400) {  // 2-4 hours
    // Match! Save to database
    await this.saveVideo({
      fileUrl: url,
      contentLength,
      durationSeconds: duration,
      bytesDownloaded: totalBytes,
      probingMethod: 'ffprobe_partial',
    });
  }
} finally {
  fs.unlinkSync(tempFile);
}
```

**Complete Prober Code**:
```typescript
class ProberService {
  private readonly MAX_PROBE_BYTES = 2 * 1024 * 1024;

  async probeVideo(url: string): Promise<ProbeResult> {
    // HEAD request
    const headInfo = await this.getHeadInfo(url);

    if (headInfo.contentLength < 500_000_000) {
      return { skip: true, reason: 'File too small' };
    }

    // Partial download
    const startChunk = await this.fetchBytes(url, 0, 1_500_000);
    const endChunk = await this.fetchBytes(url, -500_000);

    const totalDownloaded = startChunk.length + endChunk.length;

    if (totalDownloaded > this.MAX_PROBE_BYTES) {
      throw new Error('Downloaded more than 2MB limit!');
    }

    // Write to temp file
    const tempFile = `/tmp/probe_${Date.now()}.part`;
    fs.writeFileSync(tempFile, Buffer.concat([startChunk, endChunk]));

    try {
      const metadata = await this.runFFprobe(tempFile);
      return {
        success: true,
        duration: metadata.format.duration,
        bytesDownloaded: totalDownloaded,
        metadata,
      };
    } finally {
      fs.unlinkSync(tempFile);
    }
  }

  async fetchBytes(url: string, start: number, end?: number): Promise<Buffer> {
    const rangeHeader = end
      ? `bytes=${start}-${end}`
      : `bytes=${start}-`;

    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      headers: { Range: rangeHeader },
      timeout: 30000,
    });

    return Buffer.from(response.data);
  }

  async runFFprobe(filePath: string): Promise<any> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) reject(err);
        else resolve(metadata);
      });
    });
  }
}
```

---

### 4. FFprobe Integration

**Dependencies**:
```json
{
  "dependencies": {
    "ffprobe-static": "^3.1.0",
    "fluent-ffmpeg": "^2.1.2"
  }
}
```

**Setup**:
```typescript
import ffprobeStatic from 'ffprobe-static';
import ffmpeg from 'fluent-ffmpeg';

ffmpeg.setFfprobePath(ffprobeStatic.path);
```

**Example Output**:
```json
{
  "format": {
    "filename": "/tmp/probe_123.part",
    "duration": "7856.45",
    "size": "524288000",
    "bit_rate": "532000"
  },
  "streams": [
    {
      "codec_name": "h264",
      "width": 1920,
      "height": 1080,
      "duration": "7856.45"
    }
  ]
}
```

**Timeout**: 15 seconds per probe

---

### 5. FTP Scanner

**Purpose**: Discover anonymous FTP servers with video files

**Implementation**:
```typescript
import { Client } from 'basic-ftp';

class FTPScanner {
  async scanHost(host: string, port = 21): Promise<FTPScanResult> {
    const client = new Client();
    client.ftp.timeout = 10000; // 10s timeout

    try {
      await client.access({
        host,
        port,
        user: 'anonymous',
        password: 'anonymous@',
      });

      // Recursive file listing (max depth 3)
      const files = await this.recursiveList(client, '/', 3);
      const videos = files.filter(f => this.isVideoFile(f.name));

      // Save to database
      await this.saveFTPServer({
        host,
        port,
        anonymousAllowed: true,
        videosCount: videos.length,
        status: 'active',
      });

      return { success: true, videosFound: videos.length };

    } catch (err) {
      await this.saveFTPServer({
        host,
        port,
        anonymousAllowed: false,
        status: 'error',
        errorMessage: err.message,
      });

      return { success: false, error: err.message };
    } finally {
      client.close();
    }
  }

  async recursiveList(client: Client, path: string, maxDepth: number): Promise<any[]> {
    if (maxDepth <= 0) return [];

    const items = await client.list(path);
    let allFiles = [];

    for (const item of items) {
      if (item.isDirectory) {
        const subFiles = await this.recursiveList(
          client,
          `${path}/${item.name}`,
          maxDepth - 1
        );
        allFiles = allFiles.concat(subFiles);
      } else {
        allFiles.push({ ...item, fullPath: `${path}/${item.name}` });
      }
    }

    return allFiles;
  }

  isVideoFile(filename: string): boolean {
    return /\.(mp4|mkv|avi|webm|mov|m4v|mpg|mpeg)$/i.test(filename);
  }
}
```

**Discovery Methods**:
1. User-provided IP ranges (e.g., `192.168.1.1-192.168.1.254`)
2. Port scan on port 21
3. Shodan API integration (optional)

---

### 6. Cron Scheduler

**Package**: `node-cron`

**Installation**:
```bash
npm install node-cron @types/node-cron
```

**Implementation**:
```typescript
import cron from 'node-cron';
import { Injectable, OnModuleInit } from '@nestjs/common';

@Injectable()
export class SchedulerService implements OnModuleInit {
  private crawlJob: cron.ScheduledTask;
  private ftpJob: cron.ScheduledTask;

  async onModuleInit() {
    await this.initializeSchedules();
  }

  async initializeSchedules() {
    const config = await this.getScheduleConfig();

    if (config.crawlSchedule && config.enabled) {
      this.crawlJob = cron.schedule(config.crawlSchedule, async () => {
        console.log('Starting scheduled HTTP crawl...');
        await this.crawlerService.runScheduledCrawl();
      });
    }

    if (config.ftpScanSchedule && config.enabled) {
      this.ftpJob = cron.schedule(config.ftpScanSchedule, async () => {
        console.log('Starting scheduled FTP scan...');
        await this.ftpService.runScheduledScan();
      });
    }
  }

  async updateSchedule(cronExpression: string, type: 'crawl' | 'ftp') {
    if (type === 'crawl') {
      this.crawlJob?.stop();
      this.crawlJob = cron.schedule(cronExpression, async () => {
        await this.crawlerService.runScheduledCrawl();
      });
    } else {
      this.ftpJob?.stop();
      this.ftpJob = cron.schedule(cronExpression, async () => {
        await this.ftpService.runScheduledScan();
      });
    }

    // Save to database
    await this.saveScheduleConfig(cronExpression, type);
  }

  getStatus() {
    return {
      crawlJob: this.crawlJob ? 'running' : 'stopped',
      ftpJob: this.ftpJob ? 'running' : 'stopped',
    };
  }
}
```

**Cron Expressions**:
```
0 2 * * *      # Daily at 2:00 AM
0 3 * * 0      # Weekly on Sunday at 3:00 AM
*/30 * * * *   # Every 30 minutes
0 */6 * * *    # Every 6 hours
```

---

## API Endpoints

### Sources Management

```typescript
// Add new source
POST /api/v1/crawler/sources
{
  "url": "https://example.com/videos",
  "priority": 10,
  "depthLimit": 3,
  "enabled": true
}

// List all sources
GET /api/v1/crawler/sources?page=1&limit=20&enabled=true

// Update source
PUT /api/v1/crawler/sources/:id
{
  "enabled": false,
  "priority": 5
}

// Delete source
DELETE /api/v1/crawler/sources/:id

// Bulk import
POST /api/v1/crawler/sources/import
Content-Type: multipart/form-data
file: urls.txt (one URL per line)
```

### Videos Management

```typescript
// List discovered videos
GET /api/v1/crawler/videos?page=1&limit=50&minSize=500000000&minDuration=14400

// Get video details
GET /api/v1/crawler/videos/:id

// Export to CSV
GET /api/v1/crawler/videos/export?format=csv

// Delete video
DELETE /api/v1/crawler/videos/:id
```

### Crawler Jobs

```typescript
// Trigger manual crawl
POST /api/v1/crawler/jobs/trigger
{
  "sourceIds": [1, 2, 3],  // Optional, all if empty
  "config": {
    "concurrency": 5,
    "depth": 3
  }
}

// List jobs
GET /api/v1/crawler/jobs?page=1&limit=20&status=completed

// Get job details
GET /api/v1/crawler/jobs/:id

// Cancel running job
DELETE /api/v1/crawler/jobs/:id
```

### FTP Scanner

```typescript
// Trigger FTP scan
POST /api/v1/ftp/scan
{
  "ipRanges": ["192.168.1.1-192.168.1.254"],
  "ports": [21, 2121]
}

// List FTP servers
GET /api/v1/ftp/servers?anonymous=true

// Get FTP server details
GET /api/v1/ftp/servers/:id
```

### Scheduler

```typescript
// Get current schedule
GET /api/v1/scheduler/config

// Update schedule
PUT /api/v1/scheduler/config
{
  "crawlSchedule": "0 2 * * *",
  "ftpScanSchedule": "0 3 * * 0",
  "enabled": true
}

// Get scheduler status
GET /api/v1/scheduler/status
```

---

## Frontend UI (Vue 3)

### Project Structure

```
apps/crawler-ui/
├── src/
│   ├── components/
│   │   ├── SourceList.vue
│   │   ├── SourceForm.vue
│   │   ├── VideoResults.vue
│   │   ├── VideoFilters.vue
│   │   ├── CrawlControls.vue
│   │   ├── FTPServers.vue
│   │   ├── JobHistory.vue
│   │   ├── ScheduleConfig.vue
│   │   └── Dashboard.vue
│   ├── views/
│   │   ├── DashboardView.vue
│   │   ├── SourcesView.vue
│   │   ├── VideosView.vue
│   │   ├── FTPView.vue
│   │   └── SettingsView.vue
│   ├── stores/
│   │   ├── crawler.store.ts
│   │   ├── ftp.store.ts
│   │   └── scheduler.store.ts
│   ├── services/
│   │   └── api.service.ts
│   ├── router/
│   │   └── index.ts
│   └── App.vue
└── package.json
```

### Key Components

#### 1. CrawlControls.vue

```vue
<template>
  <div class="space-y-4 p-6 bg-white rounded-lg shadow">
    <h2 class="text-2xl font-bold">Crawler Controls</h2>

    <!-- Add URL -->
    <div class="flex gap-4">
      <input
        v-model="newUrl"
        type="text"
        placeholder="Enter URL to crawl"
        class="flex-1 px-4 py-2 border rounded"
      />
      <button
        @click="addAndCrawl"
        class="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
      >
        Add & Crawl
      </button>
    </div>

    <!-- Action Buttons -->
    <div class="flex gap-4">
      <button
        @click="triggerCrawl"
        :disabled="loading"
        class="px-6 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
      >
        {{ loading ? 'Crawling...' : 'Start Crawl Now' }}
      </button>

      <button
        @click="scanFTP"
        :disabled="loading"
        class="px-6 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
      >
        Scan for Anonymous FTP
      </button>
    </div>

    <!-- Status -->
    <div v-if="status" class="p-4 bg-blue-50 rounded">
      <p class="text-sm">{{ status }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useCrawlerStore } from '@/stores/crawler.store';

const crawlerStore = useCrawlerStore();
const newUrl = ref('');
const loading = ref(false);
const status = ref('');

async function addAndCrawl() {
  if (!newUrl.value) return;

  loading.value = true;
  status.value = 'Adding source and starting crawl...';

  try {
    await crawlerStore.addSource(newUrl.value);
    await crawlerStore.triggerCrawl();
    newUrl.value = '';
    status.value = 'Crawl started successfully!';
  } catch (err) {
    status.value = `Error: ${err.message}`;
  } finally {
    loading.value = false;
  }
}

async function triggerCrawl() {
  loading.value = true;
  status.value = 'Starting crawl...';

  try {
    await crawlerStore.triggerCrawl();
    status.value = 'Crawl started successfully!';
  } catch (err) {
    status.value = `Error: ${err.message}`;
  } finally {
    loading.value = false;
  }
}

async function scanFTP() {
  loading.value = true;
  status.value = 'Starting FTP scan...';

  try {
    await crawlerStore.triggerFTPScan();
    status.value = 'FTP scan started successfully!';
  } catch (err) {
    status.value = `Error: ${err.message}`;
  } finally {
    loading.value = false;
  }
}
</script>
```

#### 2. VideoResults.vue

```vue
<template>
  <div class="space-y-4 p-6 bg-white rounded-lg shadow">
    <h2 class="text-2xl font-bold">Discovered Videos</h2>

    <!-- Filters -->
    <div class="flex gap-4 mb-4">
      <input
        v-model="filters.minSize"
        type="number"
        placeholder="Min size (MB)"
        class="px-4 py-2 border rounded"
      />
      <input
        v-model="filters.minDuration"
        type="number"
        placeholder="Min duration (sec)"
        class="px-4 py-2 border rounded"
      />
      <button @click="applyFilters" class="px-4 py-2 bg-blue-600 text-white rounded">
        Filter
      </button>
      <button @click="exportCSV" class="px-4 py-2 bg-green-600 text-white rounded">
        Export CSV
      </button>
    </div>

    <!-- Results Table -->
    <div class="overflow-x-auto">
      <table class="w-full border">
        <thead>
          <tr class="bg-gray-100">
            <th class="px-4 py-2 text-left">File URL</th>
            <th class="px-4 py-2 text-left">Size</th>
            <th class="px-4 py-2 text-left">Duration</th>
            <th class="px-4 py-2 text-left">Source</th>
            <th class="px-4 py-2 text-left">Discovered</th>
            <th class="px-4 py-2 text-left">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="video in videos" :key="video.id" class="border-t hover:bg-gray-50">
            <td class="px-4 py-2">
              <a :href="video.fileUrl" target="_blank" class="text-blue-600 hover:underline">
                {{ truncate(video.fileUrl, 60) }}
              </a>
            </td>
            <td class="px-4 py-2">{{ formatSize(video.contentLength) }}</td>
            <td class="px-4 py-2">{{ video.durationHuman }}</td>
            <td class="px-4 py-2 text-sm text-gray-600">{{ video.domain }}</td>
            <td class="px-4 py-2 text-sm">{{ formatDate(video.discoveredAt) }}</td>
            <td class="px-4 py-2">
              <span :class="statusClass(video.status)" class="px-2 py-1 rounded text-xs">
                {{ video.status }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div class="flex justify-between items-center mt-4">
      <button
        @click="prevPage"
        :disabled="page === 1"
        class="px-4 py-2 bg-gray-200 rounded disabled:opacity-50"
      >
        Previous
      </button>
      <span>Page {{ page }} of {{ totalPages }}</span>
      <button
        @click="nextPage"
        :disabled="page === totalPages"
        class="px-4 py-2 bg-gray-200 rounded disabled:opacity-50"
      >
        Next
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useCrawlerStore } from '@/stores/crawler.store';

const crawlerStore = useCrawlerStore();
const filters = ref({ minSize: 500, minDuration: 14400 });
const page = ref(1);

const videos = computed(() => crawlerStore.videos);
const totalPages = computed(() => crawlerStore.totalPages);

function formatSize(bytes: number): string {
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString();
}

function truncate(str: string, len: number): string {
  return str.length > len ? str.substring(0, len) + '...' : str;
}

function statusClass(status: string): string {
  const classes = {
    verified: 'bg-green-100 text-green-800',
    pending: 'bg-yellow-100 text-yellow-800',
    failed: 'bg-red-100 text-red-800',
  };
  return classes[status] || 'bg-gray-100 text-gray-800';
}

async function applyFilters() {
  await crawlerStore.fetchVideos(filters.value);
}

async function exportCSV() {
  window.location.href = '/api/v1/crawler/videos/export?format=csv';
}

function prevPage() {
  if (page.value > 1) page.value--;
}

function nextPage() {
  if (page.value < totalPages.value) page.value++;
}
</script>
```

#### 3. Pinia Store (crawler.store.ts)

```typescript
import { defineStore } from 'pinia';
import axios from 'axios';

const API_BASE = '/api/v1/crawler';

export const useCrawlerStore = defineStore('crawler', {
  state: () => ({
    sources: [],
    videos: [],
    jobs: [],
    totalPages: 1,
    loading: false,
  }),

  actions: {
    async addSource(url: string, priority = 0, depthLimit = 2) {
      const response = await axios.post(`${API_BASE}/sources`, {
        url,
        priority,
        depthLimit,
        enabled: true,
      });
      this.sources.push(response.data);
      return response.data;
    },

    async fetchSources() {
      this.loading = true;
      const response = await axios.get(`${API_BASE}/sources`);
      this.sources = response.data;
      this.loading = false;
    },

    async fetchVideos(filters = {}) {
      this.loading = true;
      const response = await axios.get(`${API_BASE}/videos`, { params: filters });
      this.videos = response.data.items;
      this.totalPages = response.data.totalPages;
      this.loading = false;
    },

    async triggerCrawl(sourceIds = []) {
      const response = await axios.post(`${API_BASE}/jobs/trigger`, {
        sourceIds,
      });
      return response.data;
    },

    async triggerFTPScan(ipRanges = []) {
      const response = await axios.post('/api/v1/ftp/scan', {
        ipRanges,
      });
      return response.data;
    },
  },
});
```

---

## Configuration

### apps/crawler-api/config/crawler.config.ts

```typescript
export default {
  crawler: {
    concurrency: 5,
    perHostConcurrency: 2,
    requestDelay: 500,            // ms between requests
    timeout: 10000,               // Request timeout
    maxDepth: 3,
    maxPagesPerJob: 10000,
    userAgent: 'VideoCrawler/1.0 (https://example.com/bot)',
    respectRobotsTxt: false,      // Ignore robots.txt
  },

  prober: {
    maxDownloadBytes: 2 * 1024 * 1024,    // 2MB HARD LIMIT
    startChunkSize: 1.5 * 1024 * 1024,    // 1.5MB from start
    endChunkSize: 0.5 * 1024 * 1024,      // 500KB from end
    timeout: 15000,                        // 15s timeout
    minFileSize: 500 * 1024 * 1024,       // 500MB minimum
    minDuration: 7200,                     // 2 hours
    maxDuration: 14400,                    // 4 hours
  },

  ftp: {
    timeout: 10000,
    maxDepth: 3,
    anonymousUser: 'anonymous',
    anonymousPass: 'anonymous@',
  },

  scheduler: {
    defaultCrawlSchedule: '0 2 * * *',        // Daily 2 AM
    defaultFTPScanSchedule: '0 3 * * 0',     // Sunday 3 AM
  },
};
```

---

## Step 3: Tree View & Series Organization

### Overview
Add hierarchical tree view for organizing discovered videos by series/episodes, with dedicated sub-pages in the library for browsing series content.

### Database Schema Updates

**Add new table: `video_series`**
```sql
CREATE TABLE video_series (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_name TEXT NOT NULL,
    series_slug TEXT UNIQUE,
    total_episodes INTEGER DEFAULT 0,
    total_seasons INTEGER DEFAULT 0,
    discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_series_name (series_name),
    INDEX idx_series_slug (series_slug)
);
```

**Add new table: `video_episodes`**
```sql
CREATE TABLE video_episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    series_id INTEGER NOT NULL,
    video_id INTEGER NOT NULL,
    season_number INTEGER,
    episode_number INTEGER,
    episode_title TEXT,
    detected_pattern TEXT COMMENT 'e.g., S01E05, 1x05, etc.',
    FOREIGN KEY (series_id) REFERENCES video_series(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES discovered_videos(id) ON DELETE CASCADE,
    UNIQUE(series_id, season_number, episode_number),
    INDEX idx_series (series_id),
    INDEX idx_season (season_number),
    INDEX idx_episode (episode_number)
);
```

### Episode Detection Patterns

**Regex patterns to detect**:
```javascript
const EPISODE_PATTERNS = [
  /S(\d+)E(\d+)/i,           // S01E05, S1E5
  /(\d+)x(\d+)/i,            // 1x05, 01x05
  /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i,  // Season 1 Episode 5
  /Ep?\.?\s*(\d+)/i,         // Ep5, E5, Episode 5
  /Part[\s.]?(\d+)/i,        // Part 5
];
```

### Series Name Extraction Strategy

**Extract series name from directory path/parent folder (NOT from filename)**:

```javascript
extractSeriesName(url, path) {
  // Strategy 1: Use parent directory name
  // Example: /TV_Series/Breaking.Bad/Season.01/ -> "Breaking Bad"
  const pathParts = path.split('/').filter(Boolean);

  if (pathParts.length >= 2) {
    // Get parent folder (likely series name)
    const seriesFolder = pathParts[pathParts.length - 2];
    return this.cleanSeriesName(seriesFolder);
  }

  // Strategy 2: Extract from URL path
  const urlObj = new URL(url);
  const urlParts = urlObj.pathname.split('/').filter(Boolean);

  // TV_Series/Breaking.Bad.S01E05.../file.mp4
  // Use second-to-last part as series name
  if (urlParts.length >= 2) {
    return this.cleanSeriesName(urlParts[urlParts.length - 2]);
  }

  return null;
}

cleanSeriesName(folderName) {
  return folderName
    .replace(/\./g, ' ')           // Breaking.Bad -> Breaking Bad
    .replace(/Season[\s.]*\d+/gi, '') // Remove "Season 01"
    .replace(/\d{4}/g, '')         // Remove years
    .replace(/\[.*?\]/g, '')       // Remove [tags]
    .replace(/\s+/g, ' ')
    .trim();
}
```

**Important**: Keep original filename intact, only use path for series name extraction.

**Examples**:
```
URL:  http://ftp.ctgfun.com/TV_Series/Breaking.Bad/Breaking.Bad.S01E05.1080p.mp4
Path: /TV_Series/Breaking.Bad/
→ Series: "Breaking Bad" (from path)
→ Season: 1, Episode: 5 (from S01E05 pattern)
→ Filename: "Breaking.Bad.S01E05.1080p.mp4" (unchanged)

URL:  http://example.com/Shows/Game.of.Thrones.S02E10/episode.mp4
Path: /Shows/Game.of.Thrones.S02E10/
→ Series: "Game of Thrones" (from parent folder)
→ Season: 2, Episode: 10
→ Filename: "episode.mp4" (unchanged)
```

### Frontend Components

**1. Library Tree View**
```vue
<template>
  <div class="library-layout">
    <!-- Left Sidebar: Series Tree -->
    <aside class="series-sidebar">
      <h2>TV Series</h2>
      <div class="series-tree">
        <div v-for="series in seriesList"
             :key="series.id"
             class="series-item"
             @click="selectSeries(series)">
          <span class="icon">📁</span>
          <div class="series-info">
            <h3>{{ series.name }}</h3>
            <small>{{ series.totalSeasons }} seasons • {{ series.totalEpisodes }} episodes</small>
          </div>
        </div>
      </div>
    </aside>

    <!-- Main Content: Episodes Grid -->
    <main class="episodes-content">
      <div v-if="selectedSeries">
        <h1>{{ selectedSeries.name }}</h1>

        <!-- Season Tabs/Accordion -->
        <div v-for="season in seasons" :key="season.number" class="season-section">
          <h2>Season {{ season.number }}</h2>
          <div class="episodes-grid">
            <div v-for="ep in season.episodes" :key="ep.id" class="episode-card">
              <div class="episode-badge">S{{ pad(ep.season) }}E{{ pad(ep.episode) }}</div>
              <div class="episode-title">{{ ep.rawName }}</div>
              <div class="episode-meta">
                <span>{{ ep.sizeFormatted }}</span>
                <span v-if="ep.duration">{{ ep.durationHuman }}</span>
              </div>
              <a :href="ep.url" class="download-btn" target="_blank">Download</a>
            </div>
          </div>
        </div>
      </div>

      <!-- Placeholder when no series selected -->
      <div v-else class="empty-state">
        <p>Select a series from the sidebar</p>
      </div>
    </main>
  </div>
</template>
```

**2. Series Parser Service**
```javascript
class SeriesParser {
  parseEpisodeInfo(filename, path, url) {
    // Detect episode pattern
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
      pattern: episodeMatch.pattern
    };
  }

  detectEpisodePattern(filename) {
    const patterns = [
      { regex: /S(\d+)E(\d+)/i, type: 'standard' },
      { regex: /(\d+)x(\d+)/i, type: 'shorthand' },
      { regex: /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i, type: 'long' },
    ];

    for (const { regex, type } of patterns) {
      const match = filename.match(regex);
      if (match) {
        return {
          season: parseInt(match[1]),
          episode: parseInt(match[2]),
          pattern: match[0],
          type
        };
      }
    }

    return null;
  }

  extractSeriesName(url, path) {
    // Use directory structure to determine series name
    const pathParts = path.split('/').filter(Boolean);

    if (pathParts.length >= 2) {
      const seriesFolder = pathParts[pathParts.length - 2];
      return this.cleanSeriesName(seriesFolder);
    }

    return null;
  }

  cleanSeriesName(folderName) {
    return folderName
      .replace(/\./g, ' ')
      .replace(/Season[\s.]*\d+/gi, '')
      .replace(/\d{4}/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  slugify(text) {
    return text.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  async processVideo(video) {
    const episodeInfo = this.parseEpisodeInfo(
      video.rawName,
      video.path,
      video.url
    );

    if (!episodeInfo) {
      return; // Not a series episode
    }

    // Find or create series
    let series = await db.findSeries(episodeInfo.seriesName);
    if (!series) {
      series = await db.createSeries({
        series_name: episodeInfo.seriesName,
        series_slug: this.slugify(episodeInfo.seriesName)
      });
    }

    // Link episode to series
    await db.createEpisode({
      series_id: series.id,
      video_id: video.id,
      season_number: episodeInfo.season,
      episode_number: episodeInfo.episode,
      episode_title: video.name,
      detected_pattern: episodeInfo.pattern
    });

    // Update series counts
    await db.updateSeriesCounts(series.id);
  }
}
```

### API Endpoints

```javascript
// Get all series (for sidebar)
GET /api/library/series
Response: [
  {
    id: 1,
    name: "Breaking Bad",
    slug: "breaking-bad",
    totalSeasons: 5,
    totalEpisodes: 62,
    discoveredAt: "2025-11-24T10:00:00Z"
  }
]

// Get series details with episodes grouped by season
GET /api/library/series/:slug
Response: {
  id: 1,
  name: "Breaking Bad",
  slug: "breaking-bad",
  seasons: [
    {
      number: 1,
      episodes: [
        {
          id: 1,
          season: 1,
          episode: 5,
          rawName: "Breaking.Bad.S01E05.1080p.mp4",
          url: "http://...",
          sizeFormatted: "1.5 GB",
          duration: 3480,
          durationHuman: "58m",
          pattern: "S01E05"
        }
      ]
    }
  ]
}
```

### Database Service Updates

```javascript
// database.js additions
function createSeries(data) {
  const stmt = db.prepare(`
    INSERT INTO video_series (series_name, series_slug)
    VALUES (?, ?)
    ON CONFLICT(series_slug) DO UPDATE SET series_name = excluded.series_name
  `);
  return stmt.run(data.series_name, data.series_slug);
}

function findSeries(name) {
  const stmt = db.prepare('SELECT * FROM video_series WHERE series_name = ?');
  return stmt.get(name);
}

function createEpisode(data) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO video_episodes
    (series_id, video_id, season_number, episode_number, episode_title, detected_pattern)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  return stmt.run(
    data.series_id,
    data.video_id,
    data.season_number,
    data.episode_number,
    data.episode_title,
    data.detected_pattern
  );
}

function getAllSeries() {
  const stmt = db.prepare(`
    SELECT * FROM video_series
    ORDER BY series_name ASC
  `);
  return stmt.all();
}

function getSeriesWithEpisodes(slug) {
  // Get series info
  const series = db.prepare('SELECT * FROM video_series WHERE series_slug = ?').get(slug);
  if (!series) return null;

  // Get all episodes with video details
  const episodes = db.prepare(`
    SELECT
      ve.*,
      dv.raw_name, dv.file_url as url, dv.size_formatted as sizeFormatted,
      dv.duration_seconds as duration, dv.duration_human as durationHuman
    FROM video_episodes ve
    JOIN discovered_videos dv ON ve.video_id = dv.id
    WHERE ve.series_id = ?
    ORDER BY ve.season_number, ve.episode_number
  `).all(series.id);

  // Group by season
  const seasons = {};
  episodes.forEach(ep => {
    if (!seasons[ep.season_number]) {
      seasons[ep.season_number] = { number: ep.season_number, episodes: [] };
    }
    seasons[ep.season_number].episodes.push(ep);
  });

  return {
    ...series,
    seasons: Object.values(seasons)
  };
}

function updateSeriesCounts(seriesId) {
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
}
```

### Server.js Updates

```javascript
// Add new routes
app.get('/api/library/series', (req, res) => {
  try {
    const series = db.getAllSeries();
    res.json({ success: true, series });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/library/series/:slug', (req, res) => {
  try {
    const series = db.getSeriesWithEpisodes(req.params.slug);
    if (!series) {
      return res.status(404).json({ success: false, error: 'Series not found' });
    }
    res.json({ success: true, series });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});
```

### Integration with Crawler

```javascript
// In httpCrawler.js, after saving video
if (videoData.id) {
  const seriesParser = new SeriesParser();
  await seriesParser.processVideo(videoData);
}
```

### UI Styling

```css
.library-layout {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 20px;
  height: calc(100vh - 100px);
}

.series-sidebar {
  background: #16213e;
  border-radius: 8px;
  padding: 20px;
  overflow-y: auto;
}

.series-item {
  display: flex;
  gap: 12px;
  padding: 12px;
  margin-bottom: 8px;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
}

.series-item:hover,
.series-item.active {
  background: #1a1a3e;
  border-left: 3px solid #667eea;
}

.episodes-content {
  overflow-y: auto;
  padding: 20px;
}

.season-section {
  margin-bottom: 40px;
}

.season-section h2 {
  color: #667eea;
  border-bottom: 2px solid #333;
  padding-bottom: 10px;
  margin-bottom: 20px;
}

.episodes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 16px;
}

.episode-card {
  background: #16213e;
  border: 1px solid #333;
  border-radius: 8px;
  padding: 16px;
  transition: transform 0.2s;
}

.episode-card:hover {
  transform: translateY(-2px);
  border-color: #667eea;
}

.episode-badge {
  font-size: 20px;
  font-weight: bold;
  color: #667eea;
  margin-bottom: 8px;
}

.episode-title {
  font-size: 14px;
  margin-bottom: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.episode-meta {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: #888;
  margin-bottom: 12px;
}

.download-btn {
  display: block;
  padding: 8px;
  background: #667eea;
  color: white;
  text-align: center;
  border-radius: 4px;
  text-decoration: none;
  font-size: 13px;
}

.download-btn:hover {
  background: #5a6fd6;
}
```

### Implementation Tasks

**Phase 3A: Database & Backend (2 days)**
1. Add `video_series` and `video_episodes` tables to database.js schema
2. Implement SeriesParser class with path-based name extraction
3. Add database methods: createSeries, findSeries, createEpisode, etc.
4. Add API routes: GET /api/library/series and GET /api/library/series/:slug
5. Integrate SeriesParser into crawler save flow

**Phase 3B: Frontend (3 days)**
1. Create library.html page with two-column layout
2. Create series sidebar component (tree view)
3. Create episodes grid with season grouping
4. Add routing support for /library/series/:slug
5. Style with dark theme matching existing UI
6. Connect to API endpoints

**Phase 3C: Testing (1 day)**
1. Test with TV_Series URLs from ftp.ctgfun.com
2. Verify series name extraction from paths
3. Test episode pattern detection (S01E05, 1x05, etc.)
4. Test season grouping and sorting
5. Handle edge cases (non-series videos, ambiguous patterns)

### Total Time: ~6 days

---

## Implementation Phases

### Phase 1: Database Setup (2 days)

**Tasks**:
- Create MySQL database schema
- Add TypeORM entities in NestJS
- Create migration files
- Seed with sample data

**Deliverables**:
- `migrations/CreateCrawlerTables.ts`
- Entity files: `CrawlSource.entity.ts`, `DiscoveredVideo.entity.ts`, etc.
- Seed script with 10-20 sample URLs

---

### Phase 2: Backend API (4 days)

**Day 1-2: CRUD Endpoints**
- Sources management endpoints
- Videos management endpoints
- Jobs management endpoints

**Day 3-4: Crawler Service**
- Link extraction logic (Cheerio)
- URL normalization
- Queue management (p-limit)
- Database persistence

**Module Structure**:
```
apps/api/src/modules/crawler/
├── entities/
├── dto/
├── services/
├── controllers/
└── crawler.module.ts
```

---

### Phase 3: Crawler Engine (5 days)

**Day 1**: HTTP Fetcher + Link Extraction
**Day 2-3**: Prober with 2MB limit + FFprobe
**Day 4**: FTP Scanner
**Day 5**: Integration + Testing

---

### Phase 4: Cron Scheduler (2 days)

**Tasks**:
- Implement node-cron integration
- Create scheduler service
- Add configuration endpoints
- Test scheduled execution

---

### Phase 5: Frontend UI (5 days)

**Day 1**: Project setup + routing
**Day 2**: Dashboard + CrawlControls
**Day 3**: VideoResults + SourceList
**Day 4**: FTP + Settings views
**Day 5**: Polish + integration

---

### Phase 6: Docker & Deployment (2 days)

**Tasks**:
- Create Dockerfiles
- Update docker-compose.yml
- Environment configuration
- Documentation

---

## Testing Strategy

### Unit Tests
- URL extraction logic
- Video file detection regex
- Partial download byte calculations
- FFprobe parsing
- FTP connection handling

### Integration Tests
- Full crawl flow (mock HTTP server)
- Database operations
- Scheduler triggers

### E2E Tests (Playwright)
- UI: Add source → Trigger crawl → View results
- API: Full workflow via REST endpoints

---

## Timeline & Estimates

| Phase | Days | Engineer |
|-------|------|----------|
| Phase 1: Database | 2 | Backend |
| Phase 2: API | 4 | Backend |
| Phase 3: Crawler Engine | 5 | Backend |
| Phase 4: Cron | 2 | Backend |
| Phase 5: Frontend UI | 5 | Frontend |
| Phase 6: Docker | 2 | DevOps |
| Testing & QA | 3 | QA/Both |
| **Total** | **23 days** | **~1 month** |

**Parallel Work**: Frontend can start after Phase 2 (API endpoints ready)

---

## Security Considerations

Since we're ignoring robots.txt and legal restrictions:

1. **Network Isolation**: Run in controlled environment (VPN/private network)
2. **Rate Limiting**: Don't DoS target sites
3. **Access Control**: Secure the UI with authentication (JWT recommended)
4. **Data Retention**: Clear policy on storing discovered URLs
5. **Logging**: Audit trail for all crawl actions
6. **Firewall Rules**: Restrict outbound connections if needed

---

## Monitoring & Metrics

**Dashboard Metrics**:
- Total sources
- Total videos (overall + matching criteria)
- Latest job status
- Average probe time
- Success rate
- Bytes downloaded (should never exceed 2MB per video)

**Optional Prometheus Metrics**:
```
crawler_pages_processed_total
crawler_videos_found_total
crawler_bytes_downloaded_total
crawler_probe_duration_seconds
crawler_errors_total
ftp_servers_discovered_total
```

---

## Next Steps

**Immediate Actions**:

1. **Project Setup**:
   - Create new monorepo workspace or standalone project?
   - Initialize MySQL database schema
   - Set up TypeORM migrations

2. **Development Environment**:
   - Update docker-compose.yml with new services
   - Configure ports (suggested: 9010 for API, 9011 for UI)
   - Environment variables setup

3. **Seed Data**:
   - Provide initial URL list for testing
   - Sample video files for local testing

4. **Configuration**:
   - FTP IP ranges for scanning
   - Cron schedule preferences
   - Concurrency limits

**Questions to Answer**:
- Standalone project or integrate into existing NRF portal?
- Authentication method for UI (JWT, Basic Auth, or none)?
- Specific IP ranges for FTP scanning?
- Any domain restrictions or allowlists?

---

## Appendix: Sample Data

### Sample URLs (crawl_sources)
```
https://archive.org/details/movies
https://commoncrawl.org/
https://publicdomainmovie.net/
```

### Sample Cron Schedules
```
0 2 * * *       # Daily at 2 AM
0 */6 * * *     # Every 6 hours
0 0 * * 0       # Weekly on Sunday midnight
*/30 * * * *    # Every 30 minutes
```

### Expected Output Example
```json
{
  "id": 123,
  "sourceUrl": "https://archive.org/details/movies",
  "fileUrl": "https://cdn.example.com/video.mp4",
  "domain": "cdn.example.com",
  "contentType": "video/mp4",
  "contentLength": 524288000,
  "durationSeconds": 7856,
  "durationHuman": "2h 10m 56s",
  "probingMethod": "ffprobe_partial",
  "bytesDownloaded": 2097152,
  "discoveredAt": "2025-01-20T14:30:00Z",
  "status": "verified"
}
```

---

---

## Step 4: TMDB Poster Integration with Lazy Loading

### Overview
Integrate The Movie Database (TMDB) API to fetch and display movie/series posters for discovered videos. Implement lazy loading to optimize image loading performance and prevent unnecessary API calls.

### Environment Configuration

**Add to `.env`**:
```env
# TMDB API Configuration
TMDB_API_KEY=f2e3dbfc21610516b04f39759d10c211
TMDB_API_BASE_URL=https://api.themoviedb.org/3
TMDB_IMAGE_BASE_URL=https://image.tmdb.org/t/p
TMDB_POSTER_SIZE=w500
TMDB_CACHE_DURATION=604800  # 1 week in seconds
```

**Poster Size Options** (customizable via `TMDB_POSTER_SIZE`):
- `w200` - Mobile/thumbnail (200px wide)
- `w300` - Small poster
- `w500` - Medium poster (recommended for desktop)
- `w780` - Large poster
- `original` - Original resolution

### Database Schema Updates

**Update `discovered_videos` table**:
```sql
ALTER TABLE discovered_videos ADD COLUMN tmdb_id TEXT;
ALTER TABLE discovered_videos ADD COLUMN poster_path TEXT;
ALTER TABLE discovered_videos ADD COLUMN poster_fetched_at DATETIME;
CREATE INDEX idx_poster_path ON discovered_videos(poster_path);
CREATE INDEX idx_tmdb_id ON discovered_videos(tmdb_id);
```

**Update `video_series` table**:
```sql
ALTER TABLE video_series ADD COLUMN tmdb_id TEXT;
ALTER TABLE video_series ADD COLUMN poster_path TEXT;
ALTER TABLE video_series ADD COLUMN backdrop_path TEXT;
CREATE INDEX idx_series_tmdb_id ON video_series(tmdb_id);
```

### Backend Implementation

#### 1. TMDB Service (`services/tmdbService.js`)

**Purpose**: Interact with TMDB API to search and fetch poster data

```javascript
const axios = require('axios');
require('dotenv').config();

class TMDBService {
  constructor() {
    this.apiKey = process.env.TMDB_API_KEY;
    this.apiBaseUrl = process.env.TMDB_API_BASE_URL || 'https://api.themoviedb.org/3';
    this.imageBaseUrl = process.env.TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p';
    this.posterSize = process.env.TMDB_POSTER_SIZE || 'w500';

    // Rate limiting: TMDB free tier = 40 requests/10 seconds
    this.requestQueue = [];
    this.isProcessing = false;
  }

  /**
   * Search for a movie by title and year
   * @param {string} title - Movie title
   * @param {string} year - Release year (optional)
   * @returns {Promise<Object>} Search results
   */
  async searchMovie(title, year = null) {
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
   * @returns {Promise<Object>} Search results
   */
  async searchTVShow(name, year = null) {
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
   * @returns {string} Full poster URL
   */
  getPosterUrl(posterPath, size = null) {
    if (!posterPath) return null;
    const posterSize = size || this.posterSize;
    return `${this.imageBaseUrl}/${posterSize}${posterPath}`;
  }

  /**
   * Rate-limited API request
   */
  async makeRequest(endpoint, params) {
    // Simple rate limiting: max 4 requests/second
    await this.rateLimitDelay();
    return axios.get(`${this.apiBaseUrl}${endpoint}`, { params });
  }

  async rateLimitDelay() {
    return new Promise(resolve => setTimeout(resolve, 250)); // 250ms between requests
  }

  /**
   * Get TMDB configuration (poster sizes, image base URL)
   */
  getConfig() {
    return {
      imageBaseUrl: this.imageBaseUrl,
      posterSize: this.posterSize,
      availableSizes: ['w200', 'w300', 'w500', 'w780', 'original']
    };
  }
}

module.exports = new TMDBService();
```

#### 2. Poster Fetch CLI Script (`fetch-posters.js`)

**Purpose**: Batch fetch posters for existing videos (similar to `fix-episode-titles.js`)

```javascript
#!/usr/bin/env node

require('dotenv').config({ override: true });
const db = require('./services/database');
const tmdbService = require('./services/tmdbService');
const seriesParser = require('./services/seriesParser');

/**
 * Fetch TMDB posters for all videos without poster_path
 */
async function fetchPosters() {
  try {
    console.log('🎬 Starting TMDB Poster Fetch...');
    console.log();

    // Get all videos without posters
    console.log('📋 Fetching videos without posters...');
    const videos = db.getVideosWithoutPosters();

    console.log(`Found ${videos.length} videos without posters`);
    console.log();

    if (videos.length === 0) {
      console.log('✅ All videos already have posters!');
      return;
    }

    console.log('⚠️  This will make TMDB API requests (rate limit: 40/10sec)');
    console.log('   Press Ctrl+C to cancel, or wait 5 seconds to continue...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    console.log();
    console.log('🔍 Fetching posters from TMDB...');
    console.log('='.repeat(80));

    let processed = 0;
    let successful = 0;
    let failed = 0;

    for (const video of videos) {
      processed++;

      // Detect if video is series or movie
      const episodeInfo = seriesParser.parseEpisodeInfo(
        video.raw_name,
        video.file_url
      );

      let tmdbData = null;

      if (episodeInfo) {
        // TV Series
        console.log(`[${processed}/${videos.length}] 📺 Searching TV: "${episodeInfo.seriesName}"`);
        tmdbData = await tmdbService.searchTVShow(episodeInfo.seriesName, video.year);
      } else {
        // Movie
        console.log(`[${processed}/${videos.length}] 🎬 Searching Movie: "${video.title}" ${video.year || ''}`);
        tmdbData = await tmdbService.searchMovie(video.title, video.year);
      }

      if (tmdbData && tmdbData.poster_path) {
        // Save to database
        db.updatePoster(video.id, {
          tmdb_id: tmdbData.id,
          poster_path: tmdbData.poster_path,
          poster_fetched_at: new Date().toISOString()
        });

        successful++;
        console.log(`   ✓ Found poster: ${tmdbService.getPosterUrl(tmdbData.poster_path, 'w200')}`);
      } else {
        failed++;
        console.log(`   ✗ No poster found`);
      }

      // Progress indicator
      if (processed % 10 === 0) {
        console.log();
        console.log(`📊 Progress: ${processed}/${videos.length} | Success: ${successful} | Failed: ${failed}`);
        console.log();
      }
    }

    console.log();
    console.log('='.repeat(80));
    console.log('✅ POSTER FETCH COMPLETE!');
    console.log('='.repeat(80));
    console.log();
    console.log(`📊 Summary:`);
    console.log(`   Total processed: ${processed}`);
    console.log(`   Successful: ${successful} (${Math.round(successful/processed*100)}%)`);
    console.log(`   Failed: ${failed}`);
    console.log();

  } catch (error) {
    console.error();
    console.error('❌ Poster fetch failed:', error.message);
    console.error();
    process.exit(1);
  }
}

// Run fetch
if (require.main === module) {
  fetchPosters();
}

module.exports = { fetchPosters };
```

#### 3. Database Service Updates (`services/database.js`)

**Add new methods**:

```javascript
function getVideosWithoutPosters(limit = 1000) {
  const stmt = db.prepare(`
    SELECT id, title, raw_name, year, file_url
    FROM discovered_videos
    WHERE poster_path IS NULL
    ORDER BY discovered_at DESC
    LIMIT ?
  `);
  return stmt.all(limit);
}

function updatePoster(videoId, posterData) {
  const stmt = db.prepare(`
    UPDATE discovered_videos
    SET tmdb_id = ?,
        poster_path = ?,
        poster_fetched_at = ?
    WHERE id = ?
  `);
  return stmt.run(
    posterData.tmdb_id,
    posterData.poster_path,
    posterData.poster_fetched_at,
    videoId
  );
}

function updateSeriesPoster(seriesId, posterData) {
  const stmt = db.prepare(`
    UPDATE video_series
    SET tmdb_id = ?,
        poster_path = ?,
        backdrop_path = ?
    WHERE id = ?
  `);
  return stmt.run(
    posterData.tmdb_id,
    posterData.poster_path,
    posterData.backdrop_path || null,
    seriesId
  );
}

module.exports = {
  // ... existing exports
  getVideosWithoutPosters,
  updatePoster,
  updateSeriesPoster
};
```

#### 4. Server API Endpoints (`server.js`)

**Add new routes**:

```javascript
// Get TMDB configuration
app.get('/api/posters/config', (req, res) => {
  try {
    const config = tmdbService.getConfig();
    res.json({ success: true, config });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Trigger batch poster fetch
app.post('/api/posters/fetch-batch', async (req, res) => {
  try {
    const { fetchPosters } = require('./fetch-posters');

    // Run in background
    fetchPosters().catch(err => {
      console.error('Background poster fetch failed:', err);
    });

    res.json({
      success: true,
      message: 'Poster fetch started in background'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update /api/videos to include poster_path
app.get('/api/videos', async (req, res) => {
  try {
    const { limit = 50, offset = 0 } = req.query;
    const videos = db.getDiscoveredVideos(parseInt(limit), parseInt(offset));

    // Add full poster URLs
    const videosWithPosters = videos.map(video => ({
      ...video,
      posterUrl: video.poster_path
        ? tmdbService.getPosterUrl(video.poster_path)
        : null
    }));

    res.json({
      success: true,
      videos: videosWithPosters,
      totalCount: db.getTotalVideosCount()
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});
```

### Frontend Implementation

#### 1. Lazy Loading Utility (`public/lazyLoader.js`)

**Purpose**: Implement Intersection Observer for lazy loading images

```javascript
/**
 * Lazy Loading Image Manager
 * Uses Intersection Observer API for optimal performance
 */
class LazyLoader {
  constructor(options = {}) {
    this.options = {
      rootMargin: '50px',  // Load 50px before entering viewport
      threshold: 0.01,
      ...options
    };

    this.observer = null;
    this.init();
  }

  init() {
    // Check browser support
    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        this.handleIntersection.bind(this),
        this.options
      );
    } else {
      // Fallback for older browsers - load all images immediately
      console.warn('IntersectionObserver not supported, loading all images');
      this.loadAllImages();
    }
  }

  /**
   * Observe an image element for lazy loading
   * @param {HTMLImageElement} img - Image element
   */
  observe(img) {
    if (this.observer) {
      this.observer.observe(img);
    } else {
      this.loadImage(img);
    }
  }

  /**
   * Handle intersection events
   */
  handleIntersection(entries) {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        this.loadImage(img);
        this.observer.unobserve(img);
      }
    });
  }

  /**
   * Load image from data-src attribute
   * @param {HTMLImageElement} img
   */
  loadImage(img) {
    const src = img.dataset.src;

    if (!src) return;

    // Show skeleton loader
    img.classList.add('loading');

    // Create new image to preload
    const tempImg = new Image();

    tempImg.onload = () => {
      img.src = src;
      img.classList.remove('loading');
      img.classList.add('loaded');
    };

    tempImg.onerror = () => {
      img.classList.remove('loading');
      img.classList.add('error');
      // Fallback to gradient placeholder
      img.src = '';
    };

    tempImg.src = src;
  }

  /**
   * Fallback for browsers without IntersectionObserver
   */
  loadAllImages() {
    document.querySelectorAll('img[data-src]').forEach(img => {
      this.loadImage(img);
    });
  }

  /**
   * Destroy observer
   */
  destroy() {
    if (this.observer) {
      this.observer.disconnect();
    }
  }
}

// Global lazy loader instance
const lazyLoader = new LazyLoader();
```

#### 2. Update Findings Grid (`public/findings.html`)

**Replace gradient placeholder with lazy-loaded images**:

```html
<!-- Existing video card (lines 412-424) -->
<div class="video-poster">
  ${video.posterUrl
    ? `<img
        data-src="${video.posterUrl}"
        alt="${video.title}"
        class="poster-image"
        loading="lazy"
      />`
    : `<div class="poster-placeholder">
        <span class="poster-icon">🎬</span>
      </div>`
  }

  <!-- Existing badges -->
  <div class="badge badge-format">${video.format}</div>
  ${video.year ? `<div class="badge badge-year">${video.year}</div>` : ''}
  <!-- ... other badges -->
</div>
```

**Add CSS for poster images and skeleton loader**:

```css
.poster-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.poster-image.loading {
  background: linear-gradient(
    90deg,
    #2a2a2a 25%,
    #3a3a3a 50%,
    #2a2a2a 75%
  );
  background-size: 200% 100%;
  animation: skeleton-loading 1.5s infinite;
}

.poster-image.loaded {
  opacity: 1;
}

.poster-image.error {
  display: none;
}

.poster-placeholder {
  width: 100%;
  aspect-ratio: 2/3;
  background: linear-gradient(135deg, #2a2a2a 0%, #1a1a1a 100%);
  display: flex;
  align-items: center;
  justify-content: center;
}

.poster-icon {
  font-size: 60px;
  opacity: 0.3;
}

@keyframes skeleton-loading {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}
```

**Update JavaScript to initialize lazy loading**:

```javascript
// In findings.html <script> section
function renderVideoCard(video) {
  const card = document.createElement('div');
  card.className = 'video-card';
  card.innerHTML = `
    <div class="video-poster">
      ${video.posterUrl
        ? `<img
            data-src="${video.posterUrl}"
            alt="${video.title}"
            class="poster-image"
          />`
        : `<div class="poster-placeholder">
            <span class="poster-icon">🎬</span>
          </div>`
      }
      <!-- badges... -->
    </div>
    <!-- video info... -->
  `;

  // Initialize lazy loading for this image
  const img = card.querySelector('img[data-src]');
  if (img) {
    lazyLoader.observe(img);
  }

  return card;
}
```

#### 3. Update Library Page (`public/library.js`)

**Add posters to episode cards**:

```javascript
// In library.js renderEpisodeCard function (lines 143-169)
function renderEpisodeCard(episode) {
  return `
    <div class="episode-card">
      ${episode.posterUrl
        ? `<img
            data-src="${episode.posterUrl}"
            alt="${episode.episode_title}"
            class="episode-poster"
          />`
        : `<div class="episode-placeholder">📺</div>`
      }
      <div class="episode-badge">S${pad(episode.season_number)}E${pad(episode.episode_number)}</div>
      <div class="episode-title">${episode.episode_title}</div>
      <!-- ... rest of card content -->
    </div>
  `;
}

// After rendering, observe images
document.querySelectorAll('.episode-poster[data-src]').forEach(img => {
  lazyLoader.observe(img);
});
```

### Integration Workflow

**Automatic poster fetching during crawl**:

```javascript
// In httpCrawler.js or ftpCrawler.js after saving video
async function saveVideoWithPoster(videoData) {
  // Save video to database
  const savedVideo = db.saveVideo(videoData);

  // Fetch poster in background (don't block crawl)
  fetchPosterForVideo(savedVideo).catch(err => {
    console.error('Poster fetch failed:', err);
  });

  return savedVideo;
}

async function fetchPosterForVideo(video) {
  const episodeInfo = seriesParser.parseEpisodeInfo(video.raw_name, video.file_url);

  let tmdbData;
  if (episodeInfo) {
    tmdbData = await tmdbService.searchTVShow(episodeInfo.seriesName, video.year);
  } else {
    tmdbData = await tmdbService.searchMovie(video.title, video.year);
  }

  if (tmdbData && tmdbData.poster_path) {
    db.updatePoster(video.id, {
      tmdb_id: tmdbData.id,
      poster_path: tmdbData.poster_path,
      poster_fetched_at: new Date().toISOString()
    });
  }
}
```

### Implementation Tasks

**Phase 4A: Backend Setup (2 days)**
1. Add TMDB configuration to `.env`
2. Update database schema (add poster columns)
3. Create `services/tmdbService.js`
4. Add database methods: `getVideosWithoutPosters`, `updatePoster`
5. Create `fetch-posters.js` CLI tool

**Phase 4B: API Integration (1 day)**
1. Add `/api/posters/config` endpoint
2. Add `/api/posters/fetch-batch` endpoint
3. Update `/api/videos` to include poster URLs
4. Update `/api/library/series/:slug` to include poster URLs

**Phase 4C: Frontend Lazy Loading (2 days)**
1. Create `public/lazyLoader.js` utility
2. Update `findings.html` with poster images
3. Add skeleton loader CSS
4. Update `library.js` with episode posters
5. Test lazy loading with 100+ images

**Phase 4D: Testing & Optimization (1 day)**
1. Test TMDB API rate limiting
2. Test lazy loading performance
3. Test fallback to placeholder on errors
4. Test with different poster sizes (w200, w500)
5. Verify caching prevents duplicate API calls

### Total Time: ~6 days

### Performance Considerations

**TMDB API Rate Limiting**:
- Free tier: 40 requests per 10 seconds
- Implement 250ms delay between requests
- Cache results in database to avoid re-fetching
- Batch process during off-peak hours

**Lazy Loading Benefits**:
- Reduces initial page load time
- Saves bandwidth (only loads visible images)
- Improves performance for grids with 100+ items
- Better mobile performance

**Caching Strategy**:
- Cache poster_path in database (1 week TTL)
- Use browser cache for image files
- Re-fetch only if poster_fetched_at > 7 days old

### Configuration Options

**Customizable poster sizes**:
```javascript
// In frontend, support responsive images
function getPosterUrl(posterPath, screenSize) {
  const size = screenSize === 'mobile' ? 'w200' : 'w500';
  return `https://image.tmdb.org/t/p/${size}${posterPath}`;
}
```

**Environment variables**:
```env
TMDB_POSTER_SIZE=w500          # Default poster size
TMDB_CACHE_DURATION=604800     # Cache duration (seconds)
TMDB_AUTO_FETCH=true           # Auto-fetch during crawl
TMDB_BATCH_SIZE=50             # Batch processing size
```

---

**End of Project Plan**

**Ready to start implementation when you give the go-ahead!**

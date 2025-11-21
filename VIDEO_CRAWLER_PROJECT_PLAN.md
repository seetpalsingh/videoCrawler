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

**End of Project Plan**

**Ready to start implementation when you give the go-ahead!**

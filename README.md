# Video Crawler

A Node.js web crawler that discovers video files on HTTP and FTP servers with MySQL persistence.

## Features

- HTTP/HTTPS and FTP crawling
- MySQL database for persistent storage
- Fallback to in-memory mode when DB unavailable
- Automatic video file detection (mp4, mkv, avi, mov, webm, etc.)
- Title and year extraction from filenames
- File size detection via HEAD requests
- Dark theme compact UI
- Docker support

## Quick Start

### Docker (Recommended)

```bash
# Start MySQL + App
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down

# Reset database
docker-compose down -v && docker-compose up -d
```

Access: http://localhost:3000

### Local Development

```bash
# Install dependencies
npm install

# Start server (runs without MySQL in memory mode)
npm start

# Or with nodemon for development
npm run dev
```

## Configuration

### Environment Variables

| Variable      | Default       | Description    |
| ------------- | ------------- | -------------- |
| `PORT`        | 3000          | Server port    |
| `DB_HOST`     | localhost     | MySQL host     |
| `DB_PORT`     | 3306          | MySQL port     |
| `DB_USER`     | root          | MySQL user     |
| `DB_PASSWORD` | (empty)       | MySQL password |
| `DB_NAME`     | video_crawler | Database name  |

### Docker Credentials

- MySQL User: `crawler`
- MySQL Password: `crawlerpass`
- MySQL Root Password: `rootpassword`
- MySQL Port: `3306`

## API Endpoints

| Method | Endpoint       | Description            |
| ------ | -------------- | ---------------------- |
| POST   | `/api/crawl`   | Start a crawl job      |
| GET    | `/api/videos`  | List discovered videos |
| GET    | `/api/history` | Get crawl history      |
| POST   | `/api/sources` | Add crawl source       |
| GET    | `/api/sources` | List crawl sources     |
| GET    | `/api/health`  | Health check           |

### Example: Start Crawl

```bash
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{"ftpUrl": "http://example.com/videos", "maxPages": 10}'
```

### Example: FTP Crawl

```bash
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{"ftpUrl": "ftp://ftp.example.com", "maxPages": 5}'
```

## Project Structure

```
video-crawler-demo/
├── config/
│   └── database.js       # DB configuration
├── database/
│   └── schema.sql        # MySQL schema
├── public/
│   ├── index.html        # UI
│   ├── style.css         # Styles
│   └── app.js            # Frontend JS
├── services/
│   ├── database.js       # DB service
│   ├── httpCrawler.js    # HTTP crawler
│   └── ftpCrawler.js     # FTP crawler
├── utils/
│   └── titleExtractor.js # Title parsing
├── server.js             # Express server
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Database Schema

| Table               | Description            |
| ------------------- | ---------------------- |
| `crawl_sources`     | URLs to crawl          |
| `discovered_videos` | Found video files      |
| `crawl_jobs`        | Crawl history          |
| `ftp_servers`       | Discovered FTP servers |

## Supported Video Formats

`.mp4`, `.mkv`, `.avi`, `.mov`, `.webm`, `.m4v`, `.mpg`, `.mpeg`, `.ogv`, `.flv`, `.wmv`

## Troubleshooting

**Database not connecting**:

- Check if MySQL is running
- Verify credentials in environment variables
- App will fallback to memory mode if DB unavailable

**Cannot connect to FTP server**:

- Check if the FTP URL is correct
- Verify the server allows anonymous access

**No videos found**:

- Try increasing `maxPages` limit
- Check if the server has video files

## License

MIT

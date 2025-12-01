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

**Note**: Database migrations run automatically on startup.

```bash
# Start MySQL + App (migrations run automatically)
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down

# Clean this project only (containers + volumes)
npm run docker:clean

# Clean and restart this project
npm run docker:reset

# Reset database only
docker-compose down -v && docker-compose up -d

# Rebuild and restart
docker-compose down && docker-compose up -d --build
```

Access:
- **App**: http://localhost:3000
- **phpMyAdmin**: http://localhost:8080

### Local Development

```bash
# Install dependencies
npm install

# Start server (runs without MySQL in memory mode)
npm start

# Or with nodemon for development
npm run dev
```

## Available Commands

### Development & Testing
```bash
npm start                    # Start server
npm run dev                  # Start with nodemon (auto-reload)
npm run format               # Format code with Prettier
npm run format:check         # Check code formatting
npm run lint                 # Run ESLint
npm run lint:fix             # Fix ESLint errors
npm run test:tmdb            # Test TMDB API connection
```

### Database Management
```bash
npm run db:migrate           # Run database migrations
npm run db:migrate:force     # Force run migrations
npm run db:migrate:dry-run   # Preview migrations without executing
npm run db:transfer:to-mysql # Migrate SQLite → MySQL
npm run db:transfer:to-sqlite # Migrate MySQL → SQLite
npm run db:fix:mysql-text    # Fix MySQL TEXT field sizes
```

### Poster Management
```bash
npm run posters:download        # Download posters for all videos
npm run posters:download:manual # Manually download specific posters
```

### Docker Management
```bash
npm run docker:clean            # Clean this project only (containers, volumes, orphans)
npm run docker:reset            # Clean this project and restart fresh
```

## Configuration

### Environment Variables

#### Server Configuration
| Variable      | Default       | Description                      |
| ------------- | ------------- | -------------------------------- |
| `PORT`        | 3000          | Server port                      |
| `NODE_ENV`    | development   | Environment (development/production) |

#### Database Configuration
| Variable      | Default       | Description                      |
| ------------- | ------------- | -------------------------------- |
| `DB_TYPE`     | sqlite        | Database type (mysql/sqlite)     |
| `DB_HOST`     | localhost     | MySQL host                       |
| `DB_PORT`     | 3306          | MySQL port                       |
| `DB_USER`     | root          | MySQL username                   |
| `DB_PASSWORD` | (empty)       | MySQL password                   |
| `DB_NAME`     | video_crawler | MySQL database name              |
| `SQLITE_PATH` | ./data/videos.db | SQLite database file path     |

#### Crawler Configuration
| Variable                  | Default | Description                               |
| ------------------------- | ------- | ----------------------------------------- |
| `MAX_PAGES`               | 10      | Maximum pages/directories to crawl        |
| `MIN_FILE_SIZE`           | 0       | Minimum file size in bytes (0 = no limit) |
| `MAX_FILE_SIZE`           | ∞       | Maximum file size in bytes                |
| `ALLOWED_VIDEO_EXTENSIONS`| (see below) | Comma-separated video extensions      |
| `PROBE_MAX_ATTEMPTS`      | 2       | Max probe attempts before skipping file   |

**Common file size values:**
- 1 MB = `1048576`
- 10 MB = `10485760`
- 100 MB = `104857600`
- 500 MB = `524288000`
- 1 GB = `1073741824`
- 5 GB = `5368709120`
- 10 GB = `10737418240`

**Default video extensions:** `.mp4,.mkv,.avi,.mov,.webm,.m4v,.mpg,.mpeg,.ogv,.flv,.wmv`

#### TMDB API Configuration (for poster downloads)
| Variable              | Default                           | Description              |
| --------------------- | --------------------------------- | ------------------------ |
| `TMDB_API_KEY`        | (required)                        | TMDB API key             |
| `TMDB_API_BASE_URL`   | https://api.themoviedb.org/3      | TMDB API base URL        |
| `TMDB_IMAGE_BASE_URL` | https://image.tmdb.org/t/p        | TMDB image base URL      |
| `TMDB_POSTER_SIZE`    | w500                              | Poster size (w500, original, etc.) |

#### Automatic Poster Download
| Variable                      | Default | Description                                    |
| ----------------------------- | ------- | ---------------------------------------------- |
| `POSTER_AUTO_DOWNLOAD`        | false   | Auto-download posters after crawl (true/false) |
| `POSTER_AUTO_DOWNLOAD_DELAY`  | 5000    | Delay before starting (milliseconds)           |
| `POSTER_BATCH_SIZE`           | 100     | Number of posters per batch                    |

### Docker Credentials

- MySQL User: `crawler`
- MySQL Password: `crawlerpass`
- MySQL Root Password: `rootpassword`
- MySQL Port: `3306`

## API Endpoints

### Crawling
| Method | Endpoint              | Description                          |
| ------ | --------------------- | ------------------------------------ |
| POST   | `/api/crawl`          | Start a crawl job (HTTP/FTP)         |
| GET    | `/api/crawl/stream`   | Stream crawl progress (SSE)          |
| POST   | `/api/crawl/respond`  | Respond to time interval prompt      |
| POST   | `/api/crawl/stop`     | Stop an active crawl                 |

### Videos & Library
| Method | Endpoint                      | Description                      |
| ------ | ----------------------------- | -------------------------------- |
| GET    | `/api/videos`                 | List discovered videos           |
| GET    | `/api/library/series`         | Get all TV series                |
| GET    | `/api/library/series/:slug`   | Get series details with episodes |

### Management
| Method | Endpoint                  | Description                        |
| ------ | ------------------------- | ---------------------------------- |
| GET    | `/api/history`            | Get crawl history                  |
| POST   | `/api/sources`            | Add crawl source                   |
| GET    | `/api/sources`            | List crawl sources                 |
| POST   | `/api/posters/retry-failed` | Retry failed poster downloads    |
| GET    | `/api/health`             | Health check                       |

### Example: Start HTTP Crawl

```bash
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{
    "ftpUrl": "http://example.com/videos",
    "maxPages": 10,
    "enableProbing": false
  }'
```

### Example: FTP Crawl

```bash
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{
    "ftpUrl": "ftp://ftp.example.com",
    "maxPages": 5
  }'
```

### Example: Stream Crawl with SSE

```bash
curl -N "http://localhost:3000/api/crawl/stream?url=http://example.com&maxPages=10&enableProbing=false"
```

### Example: Get Videos

```bash
curl "http://localhost:3000/api/videos?limit=100&offset=0"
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

# Video Crawler Demo (FTP + HTTP)

A minimal working prototype for crawling FTP servers and HTTP websites to discover video files.

## Features

- 🔍 **Dual Protocol Support**: FTP and HTTP/HTTPS crawling
- 🎬 Automatic video file detection (mp4, mkv, avi, mov, webm, etc.)
- 🌐 Simple web interface for easy interaction
- 📊 Real-time results display with file details
- ⚡ Fast and lightweight implementation
- 🔗 Smart link extraction from HTML pages
- 📏 File size detection via HEAD requests

## Tech Stack

- **Backend**: Node.js + Express
- **FTP Client**: basic-ftp
- **HTTP Client**: axios + cheerio (HTML parsing)
- **Frontend**: Plain HTML + CSS + Vanilla JavaScript
- **Storage**: In-memory (no database for demo)

## Installation

1. **Install dependencies**:
```bash
cd video-crawler-demo
npm install
```

## Usage

1. **Start the server**:
```bash
npm start
```

2. **Open your browser**:
Navigate to `http://localhost:3000`

3. **Enter URL** (FTP or HTTP):
- **FTP Format**: `ftp://username:password@host:port`
- **HTTP Format**: `http://example.com/videos/`
- **Examples**:
  - FTP: `ftp://ftp.example.com`
  - HTTP: `http://ftp.ctgfun.com/`

4. **Start crawling**:
Click "Start Crawl" and wait for results!

## API Endpoints

### POST /api/crawl
Start a new crawl (FTP or HTTP).

**Request**:
```json
{
  "ftpUrl": "http://ftp.ctgfun.com/",
  "maxPages": 5
}
```

Or for FTP:
```json
{
  "ftpUrl": "ftp://ftp.example.com",
  "maxPages": 5
}
```

**Response**:
```json
{
  "success": true,
  "pagesScanned": 3,
  "videosFound": 12,
  "videos": [
    {
      "name": "video.mp4",
      "path": "/videos/video.mp4",
      "size": 524288000,
      "sizeFormatted": "500.00 MB",
      "url": "ftp://ftp.example.com/videos/video.mp4"
    }
  ]
}
```

### GET /api/health
Check server health.

### GET /api/history
Get crawl history (last 10 crawls).

## Configuration

Edit `server.js` to change:
- **Port**: Default is 3000
- **Max pages**: Default is 5
- **Timeout**: Default is 30 seconds

Edit `services/ftpCrawler.js` to change:
- **Video extensions**: Default includes mp4, mkv, avi, mov, webm, etc.
- **FTP timeout**: Default is 30000ms (30 seconds)

## Testing with Public FTP Servers

Some public FTP servers for testing:
- `ftp://ftp.gnu.org` (GNU Software)
- `ftp://ftp.freebsd.org` (FreeBSD)
- `ftp://ftp.debian.org` (Debian)

Note: These servers may not contain video files, but they're useful for testing the crawler functionality.

## Limitations (Demo Version)

- No database persistence (results in memory only)
- No authentication/authorization
- No duration detection (ffprobe not implemented)
- No file size filtering (500MB+ requirement)
- No HTTP crawling (FTP only)
- No cron scheduling

## Next Steps

To extend this demo into the full system (per master plan):
1. Add MySQL database for persistence
2. Implement ffprobe for video duration detection
3. Add 2MB download limit for file probing
4. Implement HTTP crawling capabilities
5. Add Vue 3 frontend with advanced UI
6. Implement cron-based scheduling
7. Add authentication and user management

## Project Structure

```
video-crawler-demo/
├── package.json              # Dependencies
├── server.js                 # Express server
├── services/
│   └── ftpCrawler.js        # FTP crawling logic
├── public/
│   ├── index.html           # Frontend UI
│   ├── style.css            # Styling
│   └── app.js               # Frontend JavaScript
└── README.md                # This file
```

## Troubleshooting

**Cannot connect to FTP server**:
- Check if the FTP URL is correct
- Verify the FTP server allows anonymous access
- Check firewall/network settings

**Server not starting**:
- Make sure port 3000 is not in use
- Run `npm install` to install dependencies

**No videos found**:
- The FTP server might not contain video files
- Try increasing the maxPages limit
- Check if the server has video files in subdirectories

## License

ISC

## Support

For issues or questions, check the server logs in the terminal where you ran `npm start`.

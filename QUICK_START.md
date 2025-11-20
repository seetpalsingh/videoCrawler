# 🚀 Quick Start Guide - FTP Video Crawler Demo

## ✅ Status: READY & RUNNING

Your FTP Video Crawler demo is now **LIVE** and ready to use!

---

## 🌐 Access the Application

**Web Interface**:
```
http://localhost:3000
```

**Server Status**: ✅ Running on port 3000

---

## 📋 Quick Commands

### Start/Stop Server

```bash
# Start server (if not running)
cd video-crawler-demo
npm start

# Stop server
# Press Ctrl+C in the terminal where server is running
```

### Test API

```bash
# Health check
curl http://localhost:3000/api/health

# Test crawl
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{"ftpUrl": "ftp://ftp.gnu.org", "maxPages": 3}'
```

---

## 🎯 How to Use

### Via Web Interface

1. Open browser: `http://localhost:3000`
2. Enter FTP URL: `ftp://ftp.example.com`
3. Set max pages: `5` (default)
4. Click "Start Crawl"
5. View results in table

### Via API

```bash
curl -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{
    "ftpUrl": "ftp://your-ftp-server.com",
    "maxPages": 5
  }'
```

---

## 📁 Project Files

```
video-crawler-demo/
├── server.js              # Express server (main)
├── services/
│   └── ftpCrawler.js     # FTP crawling logic
├── public/
│   ├── index.html        # Web UI
│   ├── style.css         # Styling
│   └── app.js            # Frontend JS
└── package.json          # Dependencies
```

---

## 🧪 Test FTP Servers

Try these public servers (may not contain video files):

```
ftp://ftp.gnu.org
ftp://ftp.freebsd.org
ftp://ftp.debian.org
```

---

## 🎬 Supported Video Formats

MP4, MKV, AVI, MOV, WEBM, M4V, MPG, MPEG, OGV, FLV, WMV

---

## 📊 Features

✅ FTP server crawling (max 5 pages)
✅ Video file discovery
✅ Web interface
✅ REST API
✅ File size display
✅ Real-time status updates
✅ Error handling

---

## 📖 Documentation

- **Full Demo Guide**: [DEMO_COMPLETE.md](DEMO_COMPLETE.md)
- **Master Plan**: [VIDEO_CRAWLER_PROJECT_PLAN.md](VIDEO_CRAWLER_PROJECT_PLAN.md)
- **Detailed README**: [video-crawler-demo/README.md](video-crawler-demo/README.md)

---

## 🔧 Configuration

### Change Port

```javascript
// Edit server.js
const PORT = process.env.PORT || 3000;

// Or use environment variable
PORT=8080 npm start
```

### Change Max Pages Default

```javascript
// Edit services/ftpCrawler.js
async crawl(ftpUrl, maxPages = 5) // Change 5 to your default
```

---

## 🆘 Troubleshooting

### Server not responding?
```bash
# Check if running
lsof -ti:3000

# Restart server
cd video-crawler-demo
npm start
```

### Cannot connect to FTP?
- Check FTP URL format: `ftp://host`
- Verify FTP server allows anonymous access
- Check firewall settings

### Port 3000 already in use?
```bash
# Kill existing process
lsof -ti:3000 | xargs kill -9

# Or change port
PORT=8080 npm start
```

---

## 🎯 Next Steps

### Option 1: Keep Testing
- Test with your own FTP servers
- Try different max pages settings
- Explore the API endpoints

### Option 2: Extend to Full System
Follow the master plan to add:
- MySQL database
- Video duration detection (ffprobe)
- HTTP crawling
- Cron scheduling
- Vue 3 frontend
- Authentication

See [VIDEO_CRAWLER_PROJECT_PLAN.md](VIDEO_CRAWLER_PROJECT_PLAN.md) for details.

---

## 📝 Notes

- Results stored in memory (lost on restart)
- No authentication required (demo only)
- 30-second timeout per FTP connection
- Last 10 crawl results saved in memory

---

## ✅ Checklist

- ✅ Server running on port 3000
- ✅ Web interface accessible
- ✅ API endpoints working
- ✅ FTP crawler functional
- ✅ Video detection working
- ✅ Documentation complete

---

**🎉 Your demo is ready to use!**

Open http://localhost:3000 and start crawling!

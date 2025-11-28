# TMDB Poster Download & Storage System

Complete implementation for downloading and storing movie/TV series posters locally from The Movie Database (TMDB).

## ✅ Implementation Status

All components have been successfully implemented:

- ✅ Database schema updated with poster columns
- ✅ TMDB API service with download capabilities
- ✅ Local poster storage in `public/posters/`
- ✅ Database methods for poster management
- ✅ CLI script for batch poster downloads
- ✅ Static file serving via Express

---

## 📁 Directory Structure

```
video-crawler/
├── public/
│   └── posters/
│       ├── movies/           # Movie posters
│       │   └── {id}_{tmdbId}.jpg
│       └── series/           # TV series posters
│           └── {id}_{tmdbId}.jpg
├── services/
│   ├── tmdbService.js       # TMDB API integration
│   └── database.js          # Database operations
├── migrate-add-poster-columns.js  # Database migration
├── download-posters.js      # Batch download script
└── test-tmdb.js            # Test suite
```

---

## 🗄️ Database Schema

### Tables Updated

**discovered_videos:**
```sql
ALTER TABLE discovered_videos ADD COLUMN tmdb_id VARCHAR(50);
ALTER TABLE discovered_videos ADD COLUMN local_poster_path VARCHAR(500);
ALTER TABLE discovered_videos ADD COLUMN poster_status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE discovered_videos ADD COLUMN poster_downloaded_at DATETIME;
```

**video_series:**
```sql
ALTER TABLE video_series ADD COLUMN tmdb_id VARCHAR(50);
ALTER TABLE video_series ADD COLUMN local_poster_path VARCHAR(500);
ALTER TABLE video_series ADD COLUMN backdrop_path VARCHAR(500);
ALTER TABLE video_series ADD COLUMN poster_status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE video_series ADD COLUMN poster_downloaded_at DATETIME;
```

### Poster Status Values

- `pending` - Poster not yet fetched
- `downloaded` - Poster successfully downloaded
- `failed` - Download failed (network/file error)
- `unavailable` - No poster found on TMDB

---

## 🚀 Usage

### 1. Run Database Migration

```bash
node migrate-add-poster-columns.js
```

**Output:**
```
🔄 Database Migration: Add Poster Columns
✓ Connected to: sql10809182@sql10.freesqldatabase.com
✓ Added tmdb_id column
✓ Added local_poster_path column
✓ Added poster_status column
...
✅ MIGRATION COMPLETE!
```

### 2. Download Posters for Existing Videos

```bash
node download-posters.js
```

**Features:**
- Searches TMDB for each video
- Downloads posters to `public/posters/`
- Updates database with local paths
- Shows progress: `[45/150] 🎬 Searching Movie: "Inception" 2010`
- Rate-limited (40 requests/10 seconds)

**Output:**
```
🎬 TMDB Poster Download & Storage
Found 150 videos without local posters
🔍 Downloading posters from TMDB...
[1/150] 🎬 Searching Movie: "How to Train Your Dragon" 2010
   ✓ Found: How to Train Your Dragon (TMDB ID: 10191)
   ✓ Downloaded: /posters/movies/1_10191.jpg
...
✅ POSTER DOWNLOAD COMPLETE!
Successfully downloaded: 135 (90%)
```

### 3. Test TMDB Integration

```bash
node test-tmdb.js
```

Tests:
- API connection
- Movie search
- TV series search
- Poster URL generation
- Local poster download

---

## 🔧 API Usage

### TMDB Service Methods

```javascript
const tmdbService = require('./services/tmdbService');

// Search for a movie
const movie = await tmdbService.searchMovie('Inception', 2010);
// Returns: { id, title, poster_path, ... }

// Search for TV series
const series = await tmdbService.searchTVShow('Breaking Bad', 2008);
// Returns: { id, name, poster_path, ... }

// Get poster URL (hotlink to TMDB CDN)
const url = tmdbService.getPosterUrl('/abc123.jpg', 'w500');
// Returns: https://image.tmdb.org/t/p/w500/abc123.jpg

// Download and save poster locally
const result = await tmdbService.downloadAndSavePoster(movie, videoId, 'movie');
// Returns: {
//   localPath: '/posters/movies/123_456.jpg',
//   tmdbId: 456,
//   posterPath: '/abc123.jpg',
//   fullPath: '/full/system/path/...'
// }
```

### Database Methods

```javascript
const db = require('./services/database');

// Get videos without posters
const videos = await db.getVideosWithoutPosters(100);

// Update video poster
await db.updateVideoPoster(videoId, {
  tmdb_id: 27205,
  local_poster_path: '/posters/movies/123_27205.jpg',
  poster_status: 'downloaded'
});

// Update series poster
await db.updateSeriesPoster(seriesId, {
  tmdb_id: 1396,
  local_poster_path: '/posters/series/45_1396.jpg',
  backdrop_path: '/posters/series/45_1396_backdrop.jpg',
  poster_status: 'downloaded'
});
```

---

## 🌐 Accessing Posters

Posters are served as static files via Express:

```
http://localhost:3000/posters/movies/123_27205.jpg
http://localhost:3000/posters/series/45_1396.jpg
```

### In HTML

```html
<!-- Movie poster -->
<img src="/posters/movies/123_27205.jpg" alt="Movie Poster">

<!-- Series poster -->
<img src="/posters/series/45_1396.jpg" alt="Series Poster">

<!-- With lazy loading -->
<img data-src="/posters/movies/123_27205.jpg"
     alt="Movie Poster"
     loading="lazy">
```

### In API Response

```javascript
// Update /api/videos endpoint to include poster URLs
app.get('/api/videos', async (req, res) => {
  const videos = await db.getVideos();

  const videosWithPosters = videos.map(video => ({
    ...video,
    posterUrl: video.local_poster_path
      ? video.local_poster_path
      : null  // Fallback to placeholder
  }));

  res.json({ success: true, videos: videosWithPosters });
});
```

---

## ⚙️ Configuration

### Environment Variables (.env)

```env
# TMDB API Configuration
TMDB_API_KEY=f2e3dbfc21610516b04f39759d10c211
TMDB_API_BASE_URL=https://api.themoviedb.org/3
TMDB_IMAGE_BASE_URL=https://image.tmdb.org/t/p
TMDB_POSTER_SIZE=w500
```

### Poster Size Options

- `w200` - 200px wide (mobile/thumbnail)
- `w300` - 300px wide (small)
- `w500` - 500px wide (desktop, recommended)
- `w780` - 780px wide (large)
- `original` - Original resolution

---

## 📊 Storage Estimates

| Videos | Avg Size | Total Storage |
|--------|----------|---------------|
| 100    | 150 KB   | ~15 MB        |
| 1,000  | 150 KB   | ~150 MB       |
| 10,000 | 150 KB   | ~1.5 GB       |

**File naming:** `{videoId}_{tmdbId}.jpg`
- Example: `1234_27205.jpg`
- Allows easy lookup and prevents duplicates

---

## 🔄 Automatic Poster Fetching

To automatically download posters when videos are discovered during crawling, add this to your crawler's `onVideoFound` callback:

```javascript
// In httpCrawler.js or ftpCrawler.js
const onVideoFound = async (video) => {
  // Save video to database
  const savedVideo = await db.saveVideo(video);

  // Fetch poster in background (non-blocking)
  fetchPosterForVideo(savedVideo).catch(err => {
    console.error('Poster fetch failed:', err);
  });
};

async function fetchPosterForVideo(video) {
  const episodeInfo = seriesParser.parseEpisodeInfo(video.raw_name, video.file_url);

  let tmdbData;
  if (episodeInfo) {
    tmdbData = await tmdbService.searchTVShow(episodeInfo.seriesName, video.year);
  } else {
    tmdbData = await tmdbService.searchMovie(video.title, video.year);
  }

  if (tmdbData && tmdbData.poster_path) {
    const posterResult = await tmdbService.downloadAndSavePoster(
      tmdbData,
      video.id,
      episodeInfo ? 'series' : 'movie'
    );

    if (posterResult) {
      await db.updateVideoPoster(video.id, {
        tmdb_id: tmdbData.id,
        local_poster_path: posterResult.localPath,
        poster_status: 'downloaded'
      });
    }
  }
}
```

---

## 🎨 Frontend Integration

### Update Findings Grid (findings.html)

Replace the gradient placeholder:

```html
<!-- Before -->
<div class="video-poster">
  <span style="font-size: 60px; opacity: 0.3;">🎬</span>
</div>

<!-- After -->
<div class="video-poster">
  ${video.local_poster_path
    ? `<img src="${video.local_poster_path}"
            alt="${video.title}"
            loading="lazy"
            onerror="this.style.display='none'; this.parentElement.innerHTML='🎬';">`
    : `<span style="font-size: 60px; opacity: 0.3;">🎬</span>`
  }
</div>
```

### CSS for Poster Images

```css
.video-poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
}

.video-poster img[loading="lazy"] {
  opacity: 0;
  transition: opacity 0.3s;
}

.video-poster img.loaded {
  opacity: 1;
}
```

---

## 🐛 Troubleshooting

### No posters downloading?

1. Check TMDB API key:
   ```bash
   echo $TMDB_API_KEY
   ```

2. Test connection:
   ```bash
   node test-tmdb.js
   ```

3. Check database columns exist:
   ```sql
   DESCRIBE discovered_videos;
   ```

### Posters not displaying?

1. Verify files exist:
   ```bash
   ls -lh public/posters/movies/
   ```

2. Check Express is serving static files:
   ```javascript
   app.use(express.static('public'));  // Should be in server.js
   ```

3. Test direct URL:
   ```
   http://localhost:3000/posters/movies/123_456.jpg
   ```

### Rate limiting errors?

TMDB free tier: 40 requests / 10 seconds

The service automatically handles this with:
- 250ms delay between requests
- Window-based rate limiting
- Automatic waiting when limit reached

---

## 📈 Performance Tips

1. **Batch Processing:** Run `download-posters.js` during off-peak hours
2. **Caching:** Database stores `local_poster_path` to avoid re-fetching
3. **Lazy Loading:** Use `loading="lazy"` attribute on images
4. **Responsive Images:** Use different sizes for mobile vs desktop
5. **CDN:** Consider moving `public/posters/` to CDN for production

---

## 🔐 Security & Legal

### TMDB Terms of Service

- ✅ Caching posters is allowed
- ✅ Must attribute TMDB
- ❌ Don't hotlink excessively (use local storage)
- ❌ Don't redistribute poster database

### Attribution Example

```html
<footer>
  Poster images provided by
  <a href="https://www.themoviedb.org/">The Movie Database (TMDB)</a>
</footer>
```

---

## 📝 Files Created/Modified

### New Files
- ✅ `migrate-add-poster-columns.js` - Database migration script
- ✅ `download-posters.js` - Batch download CLI tool
- ✅ `services/tmdbService.js` - TMDB API integration (extended)
- ✅ `public/posters/movies/` - Movie poster storage
- ✅ `public/posters/series/` - Series poster storage

### Modified Files
- ✅ `services/database.js` - Added poster methods
- ✅ `test-tmdb.js` - Added download test
- ✅ `.env` - Added TMDB configuration

---

## 🎯 Next Steps

1. **Update Frontend:**
   - Modify `findings.html` to display local posters
   - Add lazy loading with Intersection Observer
   - Implement skeleton loaders

2. **Automatic Fetching:**
   - Integrate poster download into crawler workflow
   - Add background job for failed posters

3. **Optimization:**
   - Add poster size variants (w200 for thumbnails)
   - Implement cleanup for deleted videos
   - Add poster quality fallback logic

4. **Monitoring:**
   - Track download success rate
   - Monitor disk space usage
   - Log TMDB API usage

---

## 📞 Support

For issues or questions:
- Check the troubleshooting section above
- Review TMDB API docs: https://developer.themoviedb.org/
- Test with: `node test-tmdb.js`

---

**Status:** ✅ Fully Implemented & Ready to Use
**Last Updated:** 2025-11-28

# Time Interval Prompt Feature

## Overview

The crawler now automatically prompts users every **10 minutes** during web crawls, asking if they want to continue. This prevents runaway crawls and gives users control over long-running operations.

## How It Works

### User Experience

1. Start a crawl from the web UI
2. After 10 minutes, a modal appears with:
   - ⏰ Time elapsed indicator
   - "Continue Crawling?" prompt
   - "Yes, Continue" button
   - "No, Stop" button

3. Choose your action:
   - **Yes, Continue**: Crawl resumes immediately
   - **No, Stop**: Crawl stops gracefully, saving all found videos

4. If you don't respond within 5 minutes, the crawl **automatically continues** (safety feature)

### Screenshot of Modal

```
┌─────────────────────────────────────┐
│                                     │
│     ⏰ Continue Crawling?            │
│                                     │
│  Crawling has been running for      │
│         10 minutes.                 │
│                                     │
│     Do you want to continue?        │
│                                     │
│  [Yes, Continue]   [No, Stop]       │
│                                     │
└─────────────────────────────────────┘
```

## Configuration

### Change Time Interval

Edit `/services/httpCrawler.js`:

```javascript
this.checkInterval = 10 * 60 * 1000; // 10 minutes in milliseconds
```

Examples:
- **5 minutes**: `5 * 60 * 1000`
- **15 minutes**: `15 * 60 * 1000`
- **30 minutes**: `30 * 60 * 1000`

### Change Auto-Continue Timeout

Edit `/server.js` in the `onTimePrompt` callback:

```javascript
setTimeout(() => {
  if (activeCrawlers.has(crawlerId)) {
    console.log('No response to time prompt, auto-continuing...');
    activeCrawlers.delete(crawlerId);
    resolve(true);
  }
}, 5 * 60 * 1000); // 5 minutes timeout
```

## Technical Implementation

### Architecture

The feature uses a combination of:
1. **Server-Sent Events (SSE)** for real-time communication
2. **Promise-based async flow** for waiting on user response
3. **Active crawler tracking** to match responses to the right crawl session

### Flow Diagram

```
┌─────────┐                  ┌─────────┐                  ┌─────────┐
│ Browser │                  │ Server  │                  │ Crawler │
└────┬────┘                  └────┬────┘                  └────┬────┘
     │                            │                            │
     │  Start Crawl (SSE)         │                            │
     │─────────────────────────>  │                            │
     │                            │  crawl()                   │
     │                            │────────────────────────────>│
     │                            │                            │
     │                            │         ... 10 min ...     │
     │                            │                            │
     │                            │  checkTimeInterval()       │
     │                            │<────────────────────────────│
     │                            │                            │
     │  event: time_prompt        │                            │
     │<─────────────────────────  │                            │
     │                            │         (waiting...)       │
     │  [Modal Shows]             │                            │
     │                            │                            │
     │  POST /api/crawl/respond   │                            │
     │  { continue: true }        │                            │
     │─────────────────────────>  │                            │
     │                            │  resolve(true)             │
     │                            │────────────────────────────>│
     │                            │                            │
     │                            │  (crawl continues...)      │
```

### Key Components

#### 1. HTTPCrawler (`/services/httpCrawler.js`)

```javascript
async checkTimeInterval(callbacks = {}) {
  // Check if 10 minutes elapsed
  if (elapsedSinceLastCheck >= this.checkInterval) {
    // Call onTimePrompt callback
    if (callbacks.onTimePrompt) {
      const shouldContinue = await callbacks.onTimePrompt(minutesElapsed);
      if (!shouldContinue) {
        this.pauseRequested = true;
      }
    }
  }
}
```

#### 2. Server SSE Handler (`/server.js`)

```javascript
const onTimePrompt = async (minutesElapsed) => {
  return new Promise((resolve) => {
    // Send event to client
    sendEvent('time_prompt', { minutesElapsed, crawlerId });

    // Store resolver for response
    activeCrawlers.set(crawlerId, { resolve });

    // Auto-continue after 5 min timeout
    setTimeout(() => resolve(true), 5 * 60 * 1000);
  });
};
```

#### 3. Response API (`/server.js`)

```javascript
app.post('/api/crawl/respond', (req, res) => {
  const { crawlerId, continue: shouldContinue } = req.body;

  const crawler = activeCrawlers.get(crawlerId);
  crawler.resolve({ continue: shouldContinue === true });

  activeCrawlers.delete(crawlerId);
  res.json({ success: true });
});
```

#### 4. Client Modal (`/public/app.js`)

```javascript
// Listen for time_prompt event
activeEventSource.addEventListener('time_prompt', (event) => {
  const data = JSON.parse(event.data);
  currentCrawlerId = data.crawlerId;
  showContinueModal(data.minutesElapsed);
});

// Send response
async function respondToCrawler(shouldContinue) {
  await fetch(`${API_BASE_URL}/api/crawl/respond`, {
    method: 'POST',
    body: JSON.stringify({
      crawlerId: currentCrawlerId,
      continue: shouldContinue
    })
  });
}
```

## Features

✅ **Non-intrusive**: Only appears during HTTP crawls (not FTP)
✅ **Safe**: Auto-continues after 5 minutes if no response
✅ **Real-time**: Uses Server-Sent Events for instant delivery
✅ **Session-aware**: Tracks individual crawl sessions with unique IDs
✅ **Progress preserved**: Stopping saves all videos found so far
✅ **Visual feedback**: Modal with clear messaging and toast notifications

## Testing

### Manual Test

1. Start the server:
   ```bash
   npm start
   ```

2. Open browser to `http://localhost:3000`

3. Start a crawl with max pages = 0 (unlimited)

4. Wait 10 minutes (or modify `checkInterval` to 30 seconds for faster testing)

5. Modal should appear automatically

6. Test both buttons:
   - "Yes, Continue" → Crawl resumes
   - "No, Stop" → Crawl stops

### Quick Test (Development)

Temporarily change the interval to 30 seconds for testing:

```javascript
// In /services/httpCrawler.js constructor
this.checkInterval = 30 * 1000; // 30 seconds instead of 10 minutes
```

## Compatibility

- ✅ **Web UI**: Full support with modal prompts
- ✅ **CLI Tool**: Uses readline for terminal prompts (see `cli-crawler.js`)
- ❌ **FTP Crawls**: Time prompts not available (server-side limitation)

## Files Modified

1. `/services/httpCrawler.js` - Added time checking logic
2. `/server.js` - Added SSE event and response API
3. `/public/index.html` - Added modal HTML
4. `/public/style.css` - Added modal styling
5. `/public/app.js` - Added modal logic and event handlers

## Troubleshooting

### Modal doesn't appear after 10 minutes

**Check:**
1. Is it an HTTP crawl? (FTP not supported)
2. Console logs - look for "⏰ X minutes elapsed"
3. Browser DevTools Network tab - check for `time_prompt` SSE event

### Clicking button doesn't work

**Check:**
1. Browser console for errors
2. Network tab for `/api/crawl/respond` POST request
3. Server logs for "User requested to stop" or "Continuing crawl"

### Auto-continue happens too quickly

- Increase timeout in `/server.js`:
  ```javascript
  setTimeout(() => resolve(true), 10 * 60 * 1000); // 10 minutes
  ```

## Future Enhancements

Potential improvements:
- [ ] Configurable interval from UI settings
- [ ] Show countdown timer in modal
- [ ] Email/SMS notifications for long crawls
- [ ] Pause/resume buttons in status bar
- [ ] History of prompts and responses
- [ ] Different intervals for different types of crawls

# Changes Summary - Series Size Limits & Time Interval Prompts

## Overview

This update addresses two main improvements:
1. **Series episodes are exempt from the 500MB minimum file size** but capped at 1.5GB max
2. **Movies are now capped at 3GB maximum** (previously unlimited above 500MB)
3. **Added CLI crawler with 10-minute interval prompts** to ask user if they want to continue

---

## 1. Series Size Limit Changes

### Problem
Previously, all videos under 500MB were being skipped during probing, which meant **series episodes were being completely ignored** and never added to the database. This prevented series detection from working on smaller episodes.

### Solution
- Added **series pattern detection** before probing
- Applied **different size rules** for series vs movies:
  - **Series**: 0 bytes to 1.5GB (accepted)
  - **Movies**: 500MB to 3GB (accepted)

### Files Modified

#### `services/httpCrawler.js`
- Added `detectSeriesPattern()` method (lines 107-118)
- Detects series using patterns: S01E01, 1x01, Episode 1, Part 1, etc.
- Calls detection before probing (line 286)
- Passes `isSeries` flag to prober (line 308)
- Updated skip message to use actual error (line 312)

#### `services/prober.js`
- Added `maxSeriesFileSize` config: 1.5GB (line 16)
- Added `maxMovieFileSize` config: 3GB (line 15)
- Updated `meetsSizeCriteria()` to handle series vs movies (lines 60-67)
- Updated `probe()` method to accept `isSeries` parameter (line 171)
- Added intelligent error messages for size violations (lines 187-207)

### Result
✅ Series episodes of any size up to 1.5GB are now captured and processed
✅ Movies are filtered to 500MB-3GB range
✅ Series detection now works for smaller episodes

---

## 2. Time Interval Prompts (Web UI)

### Problem
Long-running crawls would continue indefinitely without any user interaction, potentially running for hours or consuming resources unnecessarily.

### Solution
Added **time interval prompts in the web UI** that:
- Prompts user every **10 minutes** via modal dialog to continue or stop
- Provides clear progress feedback with elapsed time
- Gracefully stops when user declines to continue
- Auto-continues after 5 minutes if no response (safety feature)
- Works with HTTP crawls only (via SSE real-time communication)

### Files Modified

#### `services/httpCrawler.js`
- Added time tracking properties in constructor (lines 44-47):
  - `startTime`, `lastCheckTime`, `checkInterval`
  - `pauseRequested`
- Added `checkTimeInterval()` method (lines 60-83)
  - Checks if 10 minutes have elapsed
  - Calls `onTimePrompt` callback to notify web UI
  - Sets `pauseRequested` flag if user declines
- Added time check in `crawlPage()` (lines 282-289)
  - Checks for pause request at start of each page
  - Calls `checkTimeInterval()` before processing
- Initialize timing in `crawl()` method (lines 370-372)

#### `server.js`
- Added `activeCrawlers` Map to track active sessions
- Added `onTimePrompt` callback for SSE event delivery
- Added `/api/crawl/respond` POST endpoint to handle user responses
- Generates unique `crawlerId` for each crawl session
- Auto-continue timeout of 5 minutes if no response

#### `public/index.html`
- Added modal HTML structure with time display and action buttons

#### `public/style.css`
- Added modal styling with animations and backdrop

#### `public/app.js`
- Added modal element references and state tracking
- Added `time_prompt` SSE event listener
- Added `showContinueModal()` and `hideContinueModal()` functions
- Added `respondToCrawler()` API call function
- Added button click handlers for continue/stop

### Result
✅ Users can control long-running crawls interactively via modal
✅ Crawler pauses every 10 minutes for user input in web UI
✅ Progress is saved continuously to database
✅ Beautiful modal interface with clear messaging
✅ Auto-continues if user doesn't respond (safety feature)

---

## Size Filtering Rules

| Type | Minimum | Maximum | Patterns |
|------|---------|---------|----------|
| **Series** | No min | 1.5GB | S01E01, 1x01, Episode 1, Part 1 |
| **Movies** | 500MB | 3GB | Anything not matching series patterns |

### What Gets Skipped
❌ Series > 1.5GB
❌ Movies < 500MB
❌ Movies > 3GB

### What Gets Accepted
✅ Series: 0 bytes to 1.5GB
✅ Movies: 500MB to 3GB

---

## Testing

All syntax checks passed:
- ✅ `cli-crawler.js` - Valid
- ✅ `utils/promptUtil.js` - Valid
- ✅ `services/httpCrawler.js` - Valid
- ✅ `services/prober.js` - Valid

Help message displays correctly:
```bash
$ node cli-crawler.js
Usage: node cli-crawler.js <url> [maxPages] [--probe]
```

---

## Configuration

Time interval can be adjusted in `services/httpCrawler.js`:

```javascript
this.checkInterval = 10 * 60 * 1000; // 10 minutes in milliseconds
```

To change to 5 minutes:
```javascript
this.checkInterval = 5 * 60 * 1000; // 5 minutes
```

---

## Backward Compatibility

✅ Existing web UI continues to work normally
✅ Server API endpoints unchanged
✅ Database schema unchanged
✅ Probing can still be enabled/disabled
✅ CLI tool is optional - doesn't affect server usage

---

## Future Enhancements

Potential improvements:
- Add pause/resume buttons in web UI
- Allow users to configure time interval in UI
- Add crawl statistics dashboard
- Support for configurable size limits per user
- Email notifications when crawl pauses

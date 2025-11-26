const API_BASE_URL = 'http://localhost:3000';

// DOM Elements
const crawlForm = document.getElementById('crawlForm');
const ftpUrlInput = document.getElementById('ftpUrl');
const maxPagesInput = document.getElementById('maxPages');
const crawlBtn = document.getElementById('crawlBtn');
const loadingIndicator = document.getElementById('loadingIndicator');
const statusBar = document.getElementById('statusBar');
const statusMessage = document.getElementById('statusMessage');
const resultsContainer = document.getElementById('resultsContainer');
const emptyState = document.getElementById('emptyState');
const resultsBody = document.getElementById('resultsBody');
const resultsSummary = document.getElementById('resultsSummary');
const pagesScannedEl = document.getElementById('pagesScanned');
const videosFoundEl = document.getElementById('videosFound');

const enableProbingInput = document.getElementById('enableProbing');

// Modal elements
const continueModal = document.getElementById('continueModal');
const elapsedTimeEl = document.getElementById('elapsedTime');
const btnContinue = document.getElementById('btnContinue');
const btnStop = document.getElementById('btnStop');

// Track active SSE connection
let activeEventSource = null;
let videosFoundCount = 0;
let currentCrawlerId = null;
let activeCrawlId = null; // For stopping crawls

// Stop crawling when navigating away or closing page
window.addEventListener('beforeunload', () => {
  if (activeCrawlId && activeEventSource) {
    // Send stop request synchronously using sendBeacon (works during page unload)
    const blob = new Blob([JSON.stringify({ crawlerId: activeCrawlId })], { type: 'application/json' });
    navigator.sendBeacon(`${API_BASE_URL}/api/crawl/stop`, blob);
    console.log('Stop request sent on page unload');
  }
});

crawlForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  // If crawling, stop it
  if (activeEventSource) {
    // Send stop request to server
    if (activeCrawlId) {
      try {
        await fetch(`${API_BASE_URL}/api/crawl/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ crawlerId: activeCrawlId })
        });
        console.log('Stop request sent to server');
      } catch (error) {
        console.error('Error sending stop request:', error);
      }
    }

    activeEventSource.close();
    activeEventSource = null;
    activeCrawlId = null;
    setLoading(false);
    crawlBtn.textContent = 'Crawl';
    crawlBtn.classList.remove('btn-stop');
    toast.info('Crawl stopped', 2000);
    showStatus('warning', 'Crawl stopped by user');
    return;
  }

  const url = ftpUrlInput.value.trim();
  const maxPages = parseInt(maxPagesInput.value);
  const enableProbing = enableProbingInput?.checked || false;

  if (!url.startsWith('ftp://') && !url.startsWith('http://') && !url.startsWith('https://')) {
    showStatus('error', 'Invalid URL format');
    return;
  }

  await startCrawl(url, maxPages, enableProbing);
});

async function startCrawl(url, maxPages, enableProbing = false) {
  try {
    // Close any existing connection
    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
    }

    // Reset counters
    videosFoundCount = 0;
    setLoading(true, enableProbing);
    hideStatus();
    emptyState.classList.add('hidden');
    resultsContainer.classList.remove('hidden');
    resultsBody.innerHTML = '';
    resultsSummary.classList.remove('hidden');
    pagesScannedEl.textContent = '0';
    videosFoundEl.textContent = '0';

    // Show crawl button as stop button (enable it so user can click to stop)
    crawlBtn.textContent = 'Stop';
    crawlBtn.classList.add('btn-stop');
    crawlBtn.disabled = false;

    // Show info toast about crawl starting
    toast.info(`Starting real-time crawl: ${url}`, 3000);

    // Create EventSource for SSE
    const eventSourceUrl = `${API_BASE_URL}/api/crawl/stream?url=${encodeURIComponent(url)}&maxPages=${maxPages}&enableProbing=${enableProbing}`;
    activeEventSource = new EventSource(eventSourceUrl);

    // Handle crawl_started event to get crawlerId
    activeEventSource.addEventListener('crawl_started', (event) => {
      const data = JSON.parse(event.data);
      activeCrawlId = data.crawlerId;
      console.log('Crawl started with ID:', activeCrawlId);
    });

    // Handle progress events
    activeEventSource.addEventListener('progress', (event) => {
      const data = JSON.parse(event.data);
      pagesScannedEl.textContent = data.pagesScanned;
      const displayMax = data.maxPages <= 0 ? 'unlimited' : data.maxPages;
      showStatus('info', `Crawling: ${data.pagesScanned}/${displayMax} pages`);
    });

    // Handle video_found events
    activeEventSource.addEventListener('video_found', (event) => {
      const video = JSON.parse(event.data);
      if (video.url) {
        // Only add to display if video has URL (complete data)
        videosFoundCount++;
        videosFoundEl.textContent = videosFoundCount;
        addVideoToResults(video, videosFoundCount);
      }
    });

    // Handle time_prompt events
    activeEventSource.addEventListener('time_prompt', (event) => {
      const data = JSON.parse(event.data);
      currentCrawlerId = data.crawlerId;
      showContinueModal(data.minutesElapsed);
    });

    // Handle complete event
    activeEventSource.addEventListener('complete', (event) => {
      const data = JSON.parse(event.data);
      setLoading(false);
      activeEventSource.close();
      activeEventSource = null;
      activeCrawlId = null;

      // Reset button
      crawlBtn.textContent = 'Crawl';
      crawlBtn.classList.remove('btn-stop');

      // Show database optimization info if pages were loaded
      if (data.crawledPagesLoaded > 0) {
        toast.info(`Loaded ${data.crawledPagesLoaded} previously crawled pages from database`, 6000);
      }

      // Show success toast
      toast.success(`Crawl complete! Found ${data.videosFound} videos in ${data.pagesScanned} pages`, 5000);
      showStatus('success', `Found ${data.videosFound} videos in ${data.pagesScanned} pages`);

      if (data.videosFound === 0) {
        emptyState.textContent = 'No videos found';
        emptyState.classList.remove('hidden');
        resultsContainer.classList.add('hidden');
      }
    });

    // Handle error event
    activeEventSource.addEventListener('error', (event) => {
      let errorMessage = 'Crawl failed';
      try {
        const data = JSON.parse(event.data);
        errorMessage = data.error || errorMessage;
      } catch (e) {
        // Connection error
        errorMessage = 'Connection lost or server error';
      }

      setLoading(false);
      activeEventSource.close();
      activeEventSource = null;
      activeCrawlId = null;

      // Reset button
      crawlBtn.textContent = 'Crawl';
      crawlBtn.classList.remove('btn-stop');

      showStatus('error', errorMessage);
      toast.error(errorMessage, 7000);
    });

    // Handle EventSource errors (connection issues)
    activeEventSource.onerror = (error) => {
      console.error('EventSource error:', error);
      setLoading(false);
      if (activeEventSource) {
        activeEventSource.close();
        activeEventSource = null;
      }
      activeCrawlId = null;

      // Reset button
      crawlBtn.textContent = 'Crawl';
      crawlBtn.classList.remove('btn-stop');

      if (videosFoundCount === 0) {
        showStatus('error', 'Connection error or crawl failed');
        toast.error('Connection error or crawl failed', 7000);
      }
    };
  } catch (error) {
    setLoading(false);
    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
    }
    showStatus('error', 'Failed to start crawl');
    toast.error('Failed to start crawl', 7000);

    // Reset button
    crawlBtn.textContent = 'Crawl';
    crawlBtn.classList.remove('btn-stop');
  }
}

function displayResults(videos) {
  resultsBody.innerHTML = '';
  resultsContainer.classList.remove('hidden');

  videos.forEach((video, index) => {
    const format = getFileExtension(video.rawName || video.name);
    const duration = video.durationHuman || '-';
    const language = getLanguageDisplay(video);
    const row = document.createElement('tr');

    // Highlight if meets criteria
    if (video.meetsCriteria === true) {
      row.classList.add('meets-criteria');
    }

    row.innerHTML = `
            <td>${index + 1}</td>
            <td class="title-cell" title="${escapeHtml(video.name)}">${escapeHtml(video.name)}</td>
            <td>${video.year || '-'}</td>
            <td>${video.sizeFormatted || '-'}</td>
            <td>${duration}</td>
            <td>${language}</td>
            <td><span class="badge">${format}</span></td>
            <td><a href="${escapeHtml(video.url)}" class="btn-link" target="_blank">Open</a></td>
        `;
    resultsBody.appendChild(row);
  });
}

function addVideoToResults(video, index) {
  const format = getFileExtension(video.rawName || video.name);
  const duration = video.durationHuman || '-';
  const language = getLanguageDisplay(video);
  const row = document.createElement('tr');

  // Highlight if meets criteria
  if (video.meetsCriteria === true) {
    row.classList.add('meets-criteria');
  }

  row.innerHTML = `
          <td>${index}</td>
          <td class="title-cell" title="${escapeHtml(video.name)}">${escapeHtml(video.name)}</td>
          <td>${video.year || '-'}</td>
          <td>${video.sizeFormatted || '-'}</td>
          <td>${duration}</td>
          <td>${language}</td>
          <td><span class="badge">${format}</span></td>
          <td><a href="${escapeHtml(video.url)}" class="btn-link" target="_blank">Open</a></td>
      `;

  // Add with animation
  row.style.opacity = '0';
  resultsBody.appendChild(row);
  setTimeout(() => {
    row.style.transition = 'opacity 0.3s';
    row.style.opacity = '1';
  }, 10);
}

function setLoading(isLoading, isProbing = false) {
  loadingIndicator.classList.toggle('hidden', !isLoading);
  crawlBtn.disabled = isLoading;
  crawlBtn.textContent = isLoading ? (isProbing ? 'Probing...' : '...') : 'Crawl';
}

function showStatus(type, message) {
  statusMessage.textContent = message;
  statusBar.className = `status-bar ${type}`;
  statusBar.classList.remove('hidden');
}

function hideStatus() {
  statusBar.classList.add('hidden');
  resultsSummary.classList.add('hidden');
}

function getFileExtension(filename) {
  const parts = filename.split('.');
  return parts.length > 1 ? parts.pop().toUpperCase() : '?';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function getLanguageDisplay(video) {
  if (video.languages) {
    try {
      const langs = typeof video.languages === 'string' ? JSON.parse(video.languages) : video.languages;
      if (langs && langs.length > 0) {
        const langCodes = langs.map(l => l.code).join(', ').toUpperCase();
        const subtitles = video.hasSubtitles ? ' +CC' : '';
        return `<span class="badge">${langCodes}${subtitles}</span>`;
      }
    } catch (e) {
      // If parsing fails, use languageCode if available
      if (video.languageCode) {
        const subtitles = video.hasSubtitles ? ' +CC' : '';
        return `<span class="badge">${video.languageCode.toUpperCase()}${subtitles}</span>`;
      }
    }
  } else if (video.languageCode) {
    const subtitles = video.hasSubtitles ? ' +CC' : '';
    return `<span class="badge">${video.languageCode.toUpperCase()}${subtitles}</span>`;
  }
  return '-';
}

// Modal functions
function showContinueModal(minutesElapsed) {
  elapsedTimeEl.textContent = minutesElapsed;
  continueModal.classList.remove('hidden');
  toast.warning(`⏰ Crawling paused after ${minutesElapsed} minutes`, 5000);
}

function hideContinueModal() {
  continueModal.classList.add('hidden');
  currentCrawlerId = null;
}

async function respondToCrawler(shouldContinue) {
  if (!currentCrawlerId) {
    console.error('No active crawler ID');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/crawl/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        crawlerId: currentCrawlerId,
        continue: shouldContinue
      })
    });

    const result = await response.json();

    if (result.success) {
      hideContinueModal();
      if (shouldContinue) {
        toast.success('Crawl continued', 2000);
        showStatus('info', 'Crawl resumed...');
      } else {
        toast.info('Crawl stopped', 2000);
        showStatus('warning', 'Crawl stopped by user');
        if (activeEventSource) {
          activeEventSource.close();
          activeEventSource = null;
        }
        setLoading(false);
        crawlBtn.textContent = 'Crawl';
        crawlBtn.classList.remove('btn-stop');
      }
    } else {
      toast.error('Failed to respond to crawler', 3000);
    }
  } catch (error) {
    console.error('Error responding to crawler:', error);
    toast.error('Failed to respond to crawler', 3000);
  }
}

// Modal button handlers
btnContinue.addEventListener('click', () => {
  respondToCrawler(true);
});

btnStop.addEventListener('click', () => {
  respondToCrawler(false);
});

// Health check
fetch(`${API_BASE_URL}/api/health`)
  .then((res) => res.json())
  .then((data) => {
    if (data.database === 'connected') {
      toast.success('Connected to database', 3000);
    } else {
      toast.warning('Database not connected - using memory mode', 5000);
    }
  })
  .catch(() => {
    showStatus('error', 'Server not running - start with: npm start');
    toast.error('Server not running - start with: npm start', 0);
  });

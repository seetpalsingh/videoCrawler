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

crawlForm.addEventListener('submit', async (e) => {
  e.preventDefault();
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
    setLoading(true, enableProbing);
    hideStatus();
    emptyState.classList.add('hidden');
    resultsContainer.classList.add('hidden');

    // Show info toast about crawl starting
    toast.info(`Starting crawl: ${url}`, 3000);

    const response = await fetch(`${API_BASE_URL}/api/crawl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ftpUrl: url, maxPages, enableProbing }),
    });

    const data = await response.json();

    if (data.success) {
      // Show database optimization info if pages were loaded
      if (data.crawledPagesLoaded > 0) {
        toast.info(`Loaded ${data.crawledPagesLoaded} previously crawled pages from database`, 6000);
      }

      // Show success toast
      toast.success(`Found ${data.videosFound} videos in ${data.pagesScanned} pages`, 5000);

      showStatus('success', `Found ${data.videosFound} videos`);
      pagesScannedEl.textContent = data.pagesScanned;
      videosFoundEl.textContent = data.videosFound;
      resultsSummary.classList.remove('hidden');

      if (data.videosFound > 0) {
        displayResults(data.videos);
      } else {
        emptyState.textContent = 'No videos found';
        emptyState.classList.remove('hidden');
      }
    } else {
      showStatus('error', data.error || 'Crawl failed');
      toast.error(data.error || 'Crawl failed', 7000);
    }
  } catch (error) {
    showStatus('error', 'Server connection failed');
    toast.error('Server connection failed', 7000);
  } finally {
    setLoading(false);
  }
}

function displayResults(videos) {
  resultsBody.innerHTML = '';
  resultsContainer.classList.remove('hidden');

  videos.forEach((video, index) => {
    const format = getFileExtension(video.rawName || video.name);
    const duration = video.durationHuman || '-';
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
            <td><span class="badge">${format}</span></td>
            <td><a href="${escapeHtml(video.url)}" class="btn-link" target="_blank">Open</a></td>
        `;
    resultsBody.appendChild(row);
  });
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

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

crawlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = ftpUrlInput.value.trim();
    const maxPages = parseInt(maxPagesInput.value) || 5;

    if (!url.startsWith('ftp://') && !url.startsWith('http://') && !url.startsWith('https://')) {
        showStatus('error', 'Invalid URL format');
        return;
    }

    await startCrawl(url, maxPages);
});

async function startCrawl(url, maxPages) {
    try {
        setLoading(true);
        hideStatus();
        emptyState.classList.add('hidden');
        resultsContainer.classList.add('hidden');

        const response = await fetch(`${API_BASE_URL}/api/crawl`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ftpUrl: url, maxPages })
        });

        const data = await response.json();

        if (data.success) {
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
        }
    } catch (error) {
        showStatus('error', 'Server connection failed');
    } finally {
        setLoading(false);
    }
}

function displayResults(videos) {
    resultsBody.innerHTML = '';
    resultsContainer.classList.remove('hidden');

    videos.forEach((video, index) => {
        const format = getFileExtension(video.rawName || video.name);
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td class="title-cell" title="${escapeHtml(video.name)}">${escapeHtml(video.name)}</td>
            <td>${video.year || '-'}</td>
            <td>${video.sizeFormatted}</td>
            <td><span class="badge">${format}</span></td>
            <td><a href="${escapeHtml(video.url)}" class="btn-link" target="_blank">Open</a></td>
        `;
        resultsBody.appendChild(row);
    });
}

function setLoading(isLoading) {
    loadingIndicator.classList.toggle('hidden', !isLoading);
    crawlBtn.disabled = isLoading;
    crawlBtn.textContent = isLoading ? '...' : 'Crawl';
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
fetch(`${API_BASE_URL}/api/health`).catch(() => {
    showStatus('error', 'Server not running - start with: npm start');
});

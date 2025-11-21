// API Configuration
const API_BASE_URL = 'http://localhost:3000';

// DOM Elements
const crawlForm = document.getElementById('crawlForm');
const ftpUrlInput = document.getElementById('ftpUrl');
const maxPagesInput = document.getElementById('maxPages');
const crawlBtn = document.getElementById('crawlBtn');
const loadingIndicator = document.getElementById('loadingIndicator');
const statusMessage = document.getElementById('statusMessage');
const resultsContainer = document.getElementById('resultsContainer');
const emptyState = document.getElementById('emptyState');
const resultsBody = document.getElementById('resultsBody');
const resultsSummary = document.getElementById('resultsSummary');
const pagesScannedBadge = document.getElementById('pagesScanned');
const videosFoundBadge = document.getElementById('videosFound');

/**
 * Handle form submission
 */
crawlForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const ftpUrl = ftpUrlInput.value.trim();
    const maxPages = parseInt(maxPagesInput.value) || 5;

    // Validate URL
    if (!ftpUrl.startsWith('ftp://') && !ftpUrl.startsWith('http://') && !ftpUrl.startsWith('https://')) {
        showStatus('error', 'URL must start with ftp://, http://, or https://');
        return;
    }

    // Start crawling
    await startCrawl(ftpUrl, maxPages);
});

/**
 * Start crawl (FTP or HTTP)
 */
async function startCrawl(ftpUrl, maxPages) {
    try {
        // Show loading state
        setLoadingState(true);
        hideStatus();
        hideResults();

        // Make API request
        const response = await fetch(`${API_BASE_URL}/api/crawl`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ ftpUrl, maxPages })
        });

        const data = await response.json();

        // Handle response
        if (data.success) {
            handleSuccess(data);
        } else {
            handleError(data.error);
        }

    } catch (error) {
        console.error('Crawl error:', error);
        handleError('Failed to connect to server. Make sure the server is running.');
    } finally {
        setLoadingState(false);
    }
}

/**
 * Handle successful crawl
 */
function handleSuccess(data) {
    const { pagesScanned, videosFound, videos } = data;

    showStatus('success', `Crawl completed! Found ${videosFound} video(s) across ${pagesScanned} page(s).`);

    // Update summary badges
    pagesScannedBadge.textContent = `${pagesScanned} page${pagesScanned !== 1 ? 's' : ''}`;
    videosFoundBadge.textContent = `${videosFound} video${videosFound !== 1 ? 's' : ''}`;
    resultsSummary.classList.remove('hidden');

    if (videosFound > 0) {
        displayResults(videos);
    } else {
        showEmptyState();
    }
}

/**
 * Handle crawl error
 */
function handleError(errorMessage) {
    showStatus('error', errorMessage || 'An error occurred during crawling');
    showEmptyState();
}

/**
 * Extract file extension
 */
function getFileExtension(filename) {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop().toUpperCase() : 'N/A';
}

/**
 * Remove file extension from filename
 */
function removeFileExtension(filename) {
    const lastDotIndex = filename.lastIndexOf('.');
    return lastDotIndex > 0 ? filename.substring(0, lastDotIndex) : filename;
}

/**
 * Display results in table
 */
function displayResults(videos) {
    // Clear previous results
    resultsBody.innerHTML = '';

    // Hide empty state, show results
    emptyState.classList.add('hidden');
    resultsContainer.classList.remove('hidden');

    // Populate table
    videos.forEach((video, index) => {
        const row = document.createElement('tr');

        // Extract format from rawName (original filename with extension)
        const format = getFileExtension(video.rawName || video.name);
        const nameWithoutExt = video.name;

        row.innerHTML = `
            <td>${index + 1}</td>
            <td>
                <strong>${escapeHtml(nameWithoutExt)}</strong>
            </td>
            <td>${video.year || '-'}</td>
            <td>${video.sizeFormatted}</td>
            <td>
                <span class="badge">${format}</span>
            </td>
            <td>
                <a href="${escapeHtml(video.url)}"
                   class="btn btn-secondary"
                   target="_blank"
                   title="Open video link">
                    View
                </a>
            </td>
        `;

        resultsBody.appendChild(row);
    });
}

/**
 * Show empty state
 */
function showEmptyState() {
    resultsContainer.classList.add('hidden');
    emptyState.classList.remove('hidden');
    resultsSummary.classList.add('hidden');
}

/**
 * Hide results section
 */
function hideResults() {
    resultsContainer.classList.add('hidden');
    emptyState.classList.add('hidden');
}

/**
 * Set loading state
 */
function setLoadingState(isLoading) {
    if (isLoading) {
        loadingIndicator.classList.remove('hidden');
        crawlBtn.disabled = true;
        crawlBtn.textContent = 'Crawling...';
    } else {
        loadingIndicator.classList.add('hidden');
        crawlBtn.disabled = false;
        crawlBtn.textContent = 'Start Crawl';
    }
}

/**
 * Show status message
 */
function showStatus(type, message) {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    statusMessage.classList.remove('hidden');
}

/**
 * Hide status message
 */
function hideStatus() {
    statusMessage.classList.add('hidden');
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Check server health on page load
 */
async function checkServerHealth() {
    try {
        const response = await fetch(`${API_BASE_URL}/api/health`);
        const data = await response.json();

        if (data.success) {
            console.log('Server is running:', data.status);
        }
    } catch (error) {
        console.warn('Server might not be running. Please start the server with: npm start');
        showStatus('error', 'Cannot connect to server. Please start the server with: npm start');
    }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    checkServerHealth();
});

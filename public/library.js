// Library JavaScript - Series & Episodes Management

let allSeries = [];
let currentSeriesSlug = null;

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  loadAllSeries();
  setupSearchListener();
  setupUrlNavigation();
});

// Setup URL-based navigation
function setupUrlNavigation() {
  // Handle browser back/forward buttons
  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const seriesSlug = params.get('series');

    if (seriesSlug) {
      loadSeriesDetails(seriesSlug, false); // Don't push to history again
    } else {
      showEmptyState();
    }
  });

  // Load series from URL on initial page load
  const urlParams = new URLSearchParams(window.location.search);
  const seriesFromUrl = urlParams.get('series');

  if (seriesFromUrl) {
    // Wait for series list to load first, then load the specific series
    setTimeout(() => {
      loadSeriesDetails(seriesFromUrl, false);
    }, 100);
  }
}

// Load all series from API
async function loadAllSeries() {
  try {
    const response = await fetch('/api/library/series');
    const data = await response.json();

    if (data.success && data.series) {
      allSeries = data.series;
      renderSeriesList(allSeries);
      updateSeriesCount(allSeries.length);
    } else {
      showError('Failed to load series');
    }
  } catch (error) {
    console.error('Error loading series:', error);
    showError('Failed to connect to server');
  }
}

// Render series list in sidebar
function renderSeriesList(series) {
  const seriesList = document.getElementById('seriesList');

  if (!series || series.length === 0) {
    seriesList.innerHTML = `
      <div class="empty-state">
        <p>No series found</p>
        <small>Crawl some TV series to see them here</small>
      </div>
    `;
    return;
  }

  seriesList.innerHTML = series
    .map(
      (s) => `
      <div class="series-item ${currentSeriesSlug === s.series_slug ? 'active' : ''}"
           data-slug="${s.series_slug}"
           onclick="loadSeriesDetails('${s.series_slug}')">
        <div class="series-item-icon">📺</div>
        <div class="series-item-content">
          <div class="series-item-name">${escapeHtml(s.series_name)}</div>
          <div class="series-item-meta">
            ${s.total_seasons || 0} season${s.total_seasons !== 1 ? 's' : ''},
            ${s.total_episodes || 0} episode${s.total_episodes !== 1 ? 's' : ''}
          </div>
        </div>
      </div>
    `
    )
    .join('');
}

// Load series details with episodes
async function loadSeriesDetails(slug, updateUrl = true) {
  currentSeriesSlug = slug;

  // Update URL in address bar
  if (updateUrl) {
    const newUrl = new URL(window.location);
    newUrl.searchParams.set('series', slug);
    window.history.pushState({ series: slug }, '', newUrl);
  }

  // Update active state in sidebar
  document.querySelectorAll('.series-item').forEach((item) => {
    item.classList.toggle('active', item.dataset.slug === slug);
  });

  try {
    const response = await fetch(`/api/library/series/${slug}`);
    const data = await response.json();

    if (data.success && data.series) {
      renderSeriesDetails(data.series);
    } else {
      showError('Failed to load series details');
    }
  } catch (error) {
    console.error('Error loading series details:', error);
    showError('Failed to connect to server');
  }
}

// Render series details and episodes
function renderSeriesDetails(series) {
  const emptyState = document.getElementById('emptyState');
  const seriesDetails = document.getElementById('seriesDetails');
  const seriesTitle = document.getElementById('seriesTitle');
  const totalSeasons = document.getElementById('totalSeasons');
  const totalEpisodes = document.getElementById('totalEpisodes');
  const seasonsContainer = document.getElementById('seasonsContainer');

  // Hide empty state, show details
  emptyState.style.display = 'none';
  seriesDetails.style.display = 'block';

  // Update header
  seriesTitle.textContent = series.series_name;
  totalSeasons.textContent = series.total_seasons || 0;
  totalEpisodes.textContent = series.total_episodes || 0;

  // Render seasons and episodes
  if (!series.seasons || series.seasons.length === 0) {
    seasonsContainer.innerHTML = `
      <div class="empty-state">
        <p>No episodes found for this series</p>
      </div>
    `;
    return;
  }

  seasonsContainer.innerHTML = series.seasons
    .sort((a, b) => a.number - b.number)
    .map((season) => renderSeason(season))
    .join('');
}

// Render a single season with its episodes
function renderSeason(season) {
  return `
    <div class="season-section">
      <div class="season-header">
        <h2>Season ${season.number}</h2>
        <span class="episode-count">${season.episodes.length} episode${season.episodes.length !== 1 ? 's' : ''}</span>
      </div>

      <div class="episodes-grid">
        ${season.episodes
          .sort((a, b) => a.episode_number - b.episode_number)
          .map((episode) => renderEpisodeCard(episode))
          .join('')}
      </div>
    </div>
  `;
}

// Render a single episode card
function renderEpisodeCard(episode) {
  const languageDisplay = getLanguageDisplay(episode);

  return `
    <div class="episode-card">
      <div class="episode-number">
        E${String(episode.episode_number).padStart(2, '0')}
      </div>
      <div class="episode-info">
        <div class="episode-title">${escapeHtml(episode.episode_title || episode.rawName)}</div>
        <div class="episode-meta">
          ${episode.sizeFormatted ? `<span class="meta-badge">${episode.sizeFormatted}</span>` : ''}
          ${episode.durationHuman ? `<span class="meta-badge">${episode.durationHuman}</span>` : ''}
          ${languageDisplay ? `<span class="meta-badge">${languageDisplay}</span>` : ''}
        </div>
        <div class="episode-pattern">${escapeHtml(episode.detected_pattern)}</div>
      </div>
      <div class="episode-actions">
        <a href="${escapeHtml(episode.url)}"
           target="_blank"
           class="btn-download"
           title="Download">
          ⬇️
        </a>
      </div>
    </div>
  `;
}

// Setup search listener
function setupSearchListener() {
  const searchInput = document.getElementById('seriesSearch');
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();

    if (!query) {
      renderSeriesList(allSeries);
      return;
    }

    const filtered = allSeries.filter((s) =>
      s.series_name.toLowerCase().includes(query)
    );

    renderSeriesList(filtered);
    updateSeriesCount(filtered.length);
  });
}

// Update series count badge
function updateSeriesCount(count) {
  const seriesCount = document.getElementById('seriesCount');
  seriesCount.textContent = count;
}

// Show empty state (no series selected)
function showEmptyState() {
  const emptyState = document.getElementById('emptyState');
  const seriesDetails = document.getElementById('seriesDetails');

  emptyState.style.display = 'flex';
  seriesDetails.style.display = 'none';

  // Clear active state in sidebar
  document.querySelectorAll('.series-item').forEach((item) => {
    item.classList.remove('active');
  });

  currentSeriesSlug = null;
}

// Show error message
function showError(message) {
  const seriesList = document.getElementById('seriesList');
  seriesList.innerHTML = `
    <div class="error-state">
      <p>⚠️ ${escapeHtml(message)}</p>
    </div>
  `;
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Get language display string
function getLanguageDisplay(video) {
  if (video.languages) {
    try {
      const langs = typeof video.languages === 'string' ? JSON.parse(video.languages) : video.languages;
      if (langs && langs.length > 0) {
        const langCodes = langs.map(l => l.code).join(', ').toUpperCase();
        const subtitles = video.hasSubtitles ? ' +CC' : '';
        return `${langCodes}${subtitles}`;
      }
    } catch (e) {
      // If parsing fails, use languageCode if available
      if (video.languageCode) {
        const subtitles = video.hasSubtitles ? ' +CC' : '';
        return `${video.languageCode.toUpperCase()}${subtitles}`;
      }
    }
  } else if (video.languageCode) {
    const subtitles = video.hasSubtitles ? ' +CC' : '';
    return `${video.languageCode.toUpperCase()}${subtitles}`;
  }
  return '';
}

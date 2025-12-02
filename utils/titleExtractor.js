require('dotenv').config();

/**
 * Remove custom words from title based on TITLE_REMOVE_WORDS env variable
 * @param {string} title - The title to clean
 * @returns {string} Title with custom words removed
 */
function removeCustomWords(title) {
  const wordsToRemove = process.env.TITLE_REMOVE_WORDS;

  if (!wordsToRemove) {
    return title;
  }

  // Split by comma and trim whitespace
  const words = wordsToRemove
    .split(',')
    .map((w) => w.trim())
    .filter((w) => w);

  if (words.length === 0) {
    return title;
  }

  // Escape special regex characters in each word
  const escapedWords = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  // Create regex pattern to match any of these words (case-insensitive, word boundaries)
  const pattern = new RegExp('\\b(' + escapedWords.join('|') + ')\\b', 'gi');

  return title.replace(pattern, '').replace(/\s+/g, ' ').trim();
}

/**
 * Extract year from video filename
 * Returns the year if found, or null
 */
function extractYear(filename) {
  // Look for year pattern (1900-2099) in the filename
  const yearMatch = filename.match(/[.\s_-](19\d{2}|20\d{2})[.\s_-]/);
  return yearMatch ? yearMatch[1] : null;
}

/**
 * Extract clean title from video filename
 * Removes common patterns like resolution, year, quality indicators
 */
function extractTitle(filename) {
  let title = filename;

  // Remove file extension
  title = title.replace(/\.(mp4|mkv|avi|mov|webm|m4v|mpg|mpeg|ogv|flv|wmv)$/i, '');

  // Remove quality indicators
  title = title.replace(
    /\b(1080p|720p|480p|2160p|4K|UHD|HDR|BluRay|BRRip|WEBRip|WEB-DL|DVDRip)\b/gi,
    ''
  );

  // Remove codec info
  title = title.replace(/\b(x264|x265|h264|h265|HEVC|AAC|DTS|DD5\.1)\b/gi, '');

  // Remove release group tags [XXX] or (XXX)
  title = title.replace(/\[.*?\]/g, '');
  title = title.replace(/\(.*?\)/g, '');

  // Replace dots and underscores with spaces first
  title = title.replace(/[._-]/g, ' ');

  // Remove year only if surrounded by spaces (not part of the title)
  // This matches patterns like "Movie Title 2024 Quality" but not "2073" as the title
  title = title.replace(/\s+(19|20)\d{2}\s+/g, ' ');

  // Remove custom words from .env (languages, regional terms, etc.)
  title = removeCustomWords(title);

  // Clean up multiple spaces
  title = title.replace(/\s+/g, ' ').trim();

  return title;
}

module.exports = { extractTitle, extractYear };

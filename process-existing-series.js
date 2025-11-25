require('dotenv').config({ override: true });
const Database = require('better-sqlite3');
const crypto = require('crypto');

async function processExistingSeries() {
  try {
    console.log('Opening database...');
    const sqlite = new Database('./data/videos.db');

    // Get all videos from database
    console.log('Fetching all videos...');
    const videos = sqlite.prepare('SELECT * FROM discovered_videos').all();
    console.log(`Found ${videos.length} videos`);

    // Episode patterns (with word boundaries to avoid false positives)
    const episodePatterns = [
      { regex: /S(\d+)E(\d+)/i, type: 'standard' },
      { regex: /(\d+)x(\d+)/i, type: 'shorthand' },
      { regex: /Season[\s.]?(\d+)[\s.]?Episode[\s.]?(\d+)/i, type: 'long' },
      { regex: /[\s._-]E(\d{1,3})[\s._-]/i, type: 'episode_only' },
      { regex: /[\s._-]Ep\.?(\d{1,3})[\s._-]/i, type: 'episode_only' },
      { regex: /[\s._-]Part[\s.]?(\d+)[\s._-]/i, type: 'part' },
      { regex: /[\s._-]Episode[\s.]?(\d+)[\s._-]/i, type: 'episode_only' },
    ];

    const slugify = (text) =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    let processed = 0;
    let seriesDetected = 0;

    for (const video of videos) {
      try {
        // Detect episode pattern
        let episodeMatch = null;
        for (const { regex, type } of episodePatterns) {
          const match = video.raw_name.match(regex);
          if (match) {
            if (match[2]) {
              episodeMatch = {
                season: parseInt(match[1]),
                episode: parseInt(match[2]),
                pattern: match[0],
              };
            } else if (type === 'episode_only' || type === 'part') {
              episodeMatch = { season: 1, episode: parseInt(match[1]), pattern: match[0] };
            }
            if (episodeMatch) break;
          }
        }

        if (episodeMatch && video.path) {
          // Extract series name from path
          const decodedPath = decodeURIComponent(video.path);
          const pathParts = decodedPath.split('/').filter(Boolean);

          let seriesName = null;
          if (pathParts.length >= 2) {
            const seriesFolder = pathParts[pathParts.length - 2];
            seriesName = seriesFolder
              .replace(/\./g, ' ')
              .replace(/Season[\s.]*\d+/gi, '')
              .replace(/\d{4}/g, '')
              .replace(/\[.*?\]/g, '')
              .replace(/\(.*?\)/g, '')
              .replace(/1080p|720p|480p/gi, '')
              .replace(/WEBRip|HDTS|BluRay|DVDRip/gi, '')
              .replace(/x264|x265|HEVC/gi, '')
              .replace(/\s+/g, ' ')
              .trim();
          }

          if (seriesName && seriesName.length > 0) {
            // Find or create series
            let series = sqlite
              .prepare('SELECT * FROM video_series WHERE series_name = ?')
              .get(seriesName);

            if (!series) {
              const slug = slugify(seriesName);
              const result = sqlite
                .prepare('INSERT INTO video_series (series_name, series_slug) VALUES (?, ?)')
                .run(seriesName, slug);
              series = { id: result.lastInsertRowid };
            }

            // Create episode link
            sqlite
              .prepare(
                `
              INSERT OR REPLACE INTO video_episodes
              (series_id, video_id, season_number, episode_number, episode_title, detected_pattern)
              VALUES (?, ?, ?, ?, ?, ?)
            `
              )
              .run(
                series.id,
                video.id,
                episodeMatch.season,
                episodeMatch.episode,
                video.title || video.raw_name,
                episodeMatch.pattern
              );

            // Update series counts
            const counts = sqlite
              .prepare(
                `
              SELECT COUNT(DISTINCT season_number) as totalSeasons, COUNT(*) as totalEpisodes
              FROM video_episodes WHERE series_id = ?
            `
              )
              .get(series.id);

            sqlite
              .prepare('UPDATE video_series SET total_seasons = ?, total_episodes = ? WHERE id = ?')
              .run(counts.totalSeasons, counts.totalEpisodes, series.id);

            seriesDetected++;
            console.log(`✓ ${seriesName} S${episodeMatch.season}E${episodeMatch.episode}`);
          }
        }

        processed++;
        if (processed % 20 === 0) {
          console.log(`Processed ${processed}/${videos.length} videos...`);
        }
      } catch (error) {
        console.error(`Error processing ${video.raw_name}:`, error.message);
      }
    }

    console.log(`\n✅ Processing complete!`);
    console.log(`Processed: ${processed} videos`);
    console.log(`Series episodes detected: ${seriesDetected}`);

    // Show series stats
    const series = sqlite.prepare('SELECT * FROM video_series ORDER BY series_name').all();
    console.log(`\nCreated ${series.length} series:`);
    series.forEach((s) => {
      console.log(
        `  - ${s.series_name}: ${s.total_seasons} season(s), ${s.total_episodes} episode(s)`
      );
    });

    sqlite.close();
  } catch (error) {
    console.error('Processing failed:', error);
    process.exit(1);
  }
}

processExistingSeries();

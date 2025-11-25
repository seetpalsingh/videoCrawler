const Database = require('better-sqlite3');
const LanguageDetector = require('./services/languageDetector');

async function detectExistingLanguages() {
  try {
    console.log('Opening database...');
    const db = new Database('./data/videos.db');
    const languageDetector = new LanguageDetector();

    // Get all videos
    console.log('Fetching all videos...');
    const videos = db.prepare('SELECT * FROM discovered_videos').all();
    console.log(`Found ${videos.length} videos`);

    let processed = 0;
    let detected = 0;

    for (const video of videos) {
      try {
        // Detect language
        const languageDetection = languageDetector.detect({
          filename: video.raw_name,
          path: video.path,
          rawName: video.raw_name
        });

        const languageCode = languageDetector.getLanguageCode(languageDetection);
        const languages = languageDetection.languages.length > 0
          ? JSON.stringify(languageDetection.languages)
          : null;
        const hasSubtitles = languageDetection.hasSubtitles ? 1 : 0;

        // Update video with language info
        db.prepare(`
          UPDATE discovered_videos
          SET language_code = ?, languages = ?, has_subtitles = ?
          WHERE id = ?
        `).run(languageCode, languages, hasSubtitles, video.id);

        if (languageCode) {
          detected++;
          const formatted = languageDetector.formatLanguages(languageDetection);
          console.log(`✓ ${video.raw_name} → ${formatted}`);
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
    console.log(`Languages detected: ${detected} videos`);

    // Show language stats
    const stats = db.prepare(`
      SELECT language_code, COUNT(*) as count
      FROM discovered_videos
      WHERE language_code IS NOT NULL
      GROUP BY language_code
      ORDER BY count DESC
    `).all();

    console.log(`\nLanguage breakdown:`);
    stats.forEach((stat) => {
      console.log(`  - ${stat.language_code}: ${stat.count} video(s)`);
    });

    db.close();
  } catch (error) {
    console.error('Processing failed:', error);
    process.exit(1);
  }
}

detectExistingLanguages();

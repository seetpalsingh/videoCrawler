const Database = require('better-sqlite3');

console.log('Adding language columns to database...');
const db = new Database('./data/videos.db');

try {
  // Add language columns
  db.exec(`
    ALTER TABLE discovered_videos ADD COLUMN language_code TEXT;
    ALTER TABLE discovered_videos ADD COLUMN languages TEXT;
    ALTER TABLE discovered_videos ADD COLUMN has_subtitles INTEGER DEFAULT 0;
  `);

  console.log('✅ Language columns added successfully!');
} catch (error) {
  if (error.message.includes('duplicate column name')) {
    console.log('⚠️  Columns already exist, skipping...');
  } else {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

db.close();
console.log('Migration complete!');

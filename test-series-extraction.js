#!/usr/bin/env node

/**
 * Test series name extraction from titles
 */

const SeriesParser = require('./services/seriesParser');
const parser = new SeriesParser();

const testTitles = [
  'CID S02E05',
  'CID S02 E04',
  'Bring It On Ghost S01 E09 Hindi ESub',
  'Breaking Bad S03E12 720p BluRay',
  'Game of Thrones S08E06 FINALE 1080p WEB-DL x264',
  'The Office (US) S05E14 2009 HDRip',
  'Stranger Things S04E01 Part 1 [Netflix]',
  'The Last of Us Episode 5 Hindi Dubbed',
];

console.log('Testing Series Name Extraction from Titles');
console.log('='.repeat(80));
console.log();

testTitles.forEach((title, i) => {
  const seriesName = parser.extractSeriesNameFromTitle(title);
  console.log(`${i + 1}. "${title}"`);
  console.log(`   → Series: "${seriesName}"`);
  console.log();
});

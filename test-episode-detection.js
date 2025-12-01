#!/usr/bin/env node

/**
 * Test episode detection
 */

const SeriesParser = require('./services/seriesParser');
const parser = new SeriesParser();

const testCases = [
  {
    raw_name: 'Bring%20It%20On%20Ghost%20S01%20E09%20Hindi%20720p%20WEBRip%20x264%20ESub%20%5BDDN%5D.mkv',
    file_url: 'http://ftp.ctgfun.com/TV_Series/Bring%20It%20On%20Ghost/Bring%20It%20On%20Ghost%20S01%20E09%20Hindi%20720p%20WEBRip%20x264%20ESub%20%5BDDN%5D.mkv',
    title: 'Bring It On Ghost S01 E09 Hindi ESub'
  },
  {
    raw_name: 'CID.S02E05.mkv',
    file_url: 'http://ftp.ctgfun.com/TV_Series/CID/CID.S02E05.mkv',
    title: 'CID S02E05'
  }
];

console.log('Testing Episode Detection');
console.log('='.repeat(80));
console.log();

testCases.forEach((test, i) => {
  console.log(`Test ${i + 1}:`);
  console.log(`  Title: "${test.title}"`);
  console.log(`  Raw: "${test.raw_name}"`);
  console.log(`  URL: "${test.file_url}"`);

  const episodeInfo = parser.parseEpisodeInfo(test.raw_name, null, test.file_url);

  if (episodeInfo) {
    console.log(`  ✓ Detected as TV Series:`);
    console.log(`    Series: "${episodeInfo.seriesName}"`);
    console.log(`    Season: ${episodeInfo.season}, Episode: ${episodeInfo.episode}`);

    const cleanName = parser.extractSeriesNameFromTitle(test.title);
    console.log(`    Clean from title: "${cleanName}"`);
  } else {
    console.log(`  ✗ Not detected as TV series`);
  }
  console.log();
});

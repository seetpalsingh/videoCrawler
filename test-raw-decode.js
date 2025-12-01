#!/usr/bin/env node

const SeriesParser = require('./services/seriesParser');
const parser = new SeriesParser();

const rawName = 'Bring%20It%20On%20Ghost%20S01%20E09%20Hindi%20720p%20WEBRip%20x264%20ESub%20%5BDDN%5D.mkv';
const decoded = decodeURIComponent(rawName);

console.log('Raw (encoded):', rawName);
console.log('Decoded:', decoded);
console.log();

// Test pattern matching on both
console.log('Testing on ENCODED:');
const pattern = /S(\d+)\s+E(\d+)/i;
const match1 = rawName.match(pattern);
console.log('  Match:', match1 ? `S${match1[1]} E${match1[2]}` : 'NO MATCH');

console.log();
console.log('Testing on DECODED:');
const match2 = decoded.match(pattern);
console.log('  Match:', match2 ? `S${match2[1]} E${match2[2]}` : 'NO MATCH');

console.log();
console.log('parseEpisodeInfo result:');
const result = parser.parseEpisodeInfo(rawName, null, 'http://test.com/series/file.mkv');
console.log('  Result:', result);

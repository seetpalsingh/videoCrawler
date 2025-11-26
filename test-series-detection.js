const SeriesParser = require('./services/seriesParser');

const parser = new SeriesParser();

console.log('Testing Series Detection Improvements\n');
console.log('=' .repeat(60));

const testCases = [
  // Should be detected as series
  {
    filename: '1000.Babies.S01E01.Hindi.Malayalam.720p.WEBRip.x264.ESub [DDN].mkv',
    expected: true,
    description: 'Valid series with S01E01 pattern'
  },
  {
    filename: 'Breaking.Bad.1x05.720p.x264.mkv',
    expected: true,
    description: 'Valid series with 1x05 pattern'
  },

  // Should NOT be detected as series (false positives)
  {
    filename: 'Adithattu (2024) Malayalam 720p WEBRip x264 ESub [DDN].mp4',
    expected: false,
    description: 'Movie with 720p x264 (not 20x264)'
  },
  {
    filename: 'Happy.Gilmore.2.2025.1080p.WEBRip.x264 [DDN].mp4',
    expected: false,
    description: 'Movie sequel with .2.2025 (not episode 2)'
  },
  {
    filename: 'Smile.2.2024.1080p.WEBRip.x264 [DDN].mp4',
    expected: false,
    description: 'Movie sequel with .2.2024 (not episode 2)'
  },
  {
    filename: 'Code.3.2025.1080p.WEBRip.x264 [DDN].mp4',
    expected: false,
    description: 'Movie sequel with .3.2025 (not episode 3)'
  },
  {
    filename: 'Movie.Name.2024.1080p.x265.mkv',
    expected: false,
    description: 'Movie with year and x265 codec'
  },
  {
    filename: 'Film.Title.ep.2025.720p.mkv',
    expected: false,
    description: 'Movie with ep.2025 (year, not episode)'
  },
];

let passed = 0;
let failed = 0;

testCases.forEach((test, index) => {
  const result = parser.detectEpisodePattern(test.filename);
  const detected = result !== null;
  const success = detected === test.expected;

  console.log(`\nTest ${index + 1}: ${test.description}`);
  console.log(`Filename: ${test.filename}`);
  console.log(`Expected: ${test.expected ? 'Series' : 'NOT Series'}`);
  console.log(`Got: ${detected ? 'Series' : 'NOT Series'}`);

  if (result) {
    console.log(`Pattern: ${result.pattern} (S${result.season}E${result.episode})`);
  }

  if (success) {
    console.log('✅ PASS');
    passed++;
  } else {
    console.log('❌ FAIL');
    failed++;
  }
});

console.log('\n' + '='.repeat(60));
console.log(`\nResults: ${passed} passed, ${failed} failed out of ${testCases.length} tests`);
console.log(failed === 0 ? '\n🎉 All tests passed!' : '\n⚠️  Some tests failed');

process.exit(failed === 0 ? 0 : 1);

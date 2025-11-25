/**
 * Language Detection Service
 * Detects language from filename, path, and metadata
 */

class LanguageDetector {
  constructor() {
    // Common language patterns (order matters - check specific before general)
    this.languagePatterns = [
      // Indian Languages
      { name: 'Hindi', code: 'hi', regex: /\bHindi\b/i },
      { name: 'Malayalam', code: 'ml', regex: /\bMalayalam\b/i },
      { name: 'Tamil', code: 'ta', regex: /\bTamil\b/i },
      { name: 'Telugu', code: 'te', regex: /\bTelugu\b/i },
      { name: 'Kannada', code: 'kn', regex: /\bKannada\b/i },
      { name: 'Bengali', code: 'bn', regex: /\bBengali\b/i },
      { name: 'Marathi', code: 'mr', regex: /\bMarathi\b/i },
      { name: 'Punjabi', code: 'pa', regex: /\bPunjabi\b/i },
      { name: 'Gujarati', code: 'gu', regex: /\bGujarati\b/i },

      // International Languages
      { name: 'English', code: 'en', regex: /\bEnglish\b/i },
      { name: 'Spanish', code: 'es', regex: /\b(Spanish|Español)\b/i },
      { name: 'French', code: 'fr', regex: /\b(French|Français)\b/i },
      { name: 'German', code: 'de', regex: /\b(German|Deutsch)\b/i },
      { name: 'Italian', code: 'it', regex: /\b(Italian|Italiano)\b/i },
      { name: 'Portuguese', code: 'pt', regex: /\bPortuguese\b/i },
      { name: 'Russian', code: 'ru', regex: /\bRussian\b/i },
      { name: 'Japanese', code: 'ja', regex: /\bJapanese\b/i },
      { name: 'Korean', code: 'ko', regex: /\bKorean\b/i },
      { name: 'Chinese', code: 'zh', regex: /\bChinese\b/i },
      { name: 'Arabic', code: 'ar', regex: /\bArabic\b/i },

      // Multi-language indicators
      { name: 'Dual Audio', code: 'dual', regex: /\bDual[\s.-]?Audio\b/i },
      { name: 'Multi Audio', code: 'multi', regex: /\bMulti[\s.-]?Audio\b/i },
    ];

    // Subtitle/Audio track patterns
    this.subtitlePatterns = [
      /\bESub\b/i,           // English Subtitles
      /\bHSub\b/i,           // Hindi Subtitles
      /\bMSub\b/i,           // Malayalam Subtitles
      /\bSubbed\b/i,
      /\bSubs?\b/i,
    ];

    // Default to English for common paths
    this.defaultLanguagePaths = [
      { path: /\/English\//i, language: 'English', code: 'en' },
      { path: /\/Hindi\//i, language: 'Hindi', code: 'hi' },
      { path: /\/Tamil\//i, language: 'Tamil', code: 'ta' },
      { path: /\/Telugu\//i, language: 'Telugu', code: 'te' },
      { path: /\/Malayalam\//i, language: 'Malayalam', code: 'ml' },
    ];
  }

  /**
   * Detect language(s) from filename
   */
  detectFromFilename(filename) {
    if (!filename) return [];

    const detected = [];
    const decodedFilename = decodeURIComponent(filename);

    for (const lang of this.languagePatterns) {
      if (lang.regex.test(decodedFilename)) {
        detected.push({
          name: lang.name,
          code: lang.code,
          source: 'filename'
        });
      }
    }

    return detected;
  }

  /**
   * Detect language from directory path
   */
  detectFromPath(path) {
    if (!path) return null;

    try {
      const decodedPath = decodeURIComponent(path);

      for (const { path: pathRegex, language, code } of this.defaultLanguagePaths) {
        if (pathRegex.test(decodedPath)) {
          return {
            name: language,
            code: code,
            source: 'path'
          };
        }
      }
    } catch (error) {
      // Ignore decode errors
    }

    return null;
  }

  /**
   * Check if file has subtitles
   */
  hasSubtitles(filename) {
    if (!filename) return false;

    const decodedFilename = decodeURIComponent(filename);
    return this.subtitlePatterns.some(pattern => pattern.test(decodedFilename));
  }

  /**
   * Main detection function - combines all sources
   */
  detect(options) {
    const { filename, path, rawName } = options;
    const languages = new Map(); // Use Map to avoid duplicates

    // Priority 1: Detect from filename
    const filenameLanguages = this.detectFromFilename(filename || rawName);
    filenameLanguages.forEach(lang => {
      if (!languages.has(lang.code)) {
        languages.set(lang.code, lang);
      }
    });

    // Priority 2: Detect from path (only if no languages found in filename)
    if (languages.size === 0) {
      const pathLanguage = this.detectFromPath(path);
      if (pathLanguage) {
        languages.set(pathLanguage.code, pathLanguage);
      }
    }

    // Check for subtitles
    const subtitles = this.hasSubtitles(filename || rawName);

    return {
      languages: Array.from(languages.values()),
      primary: languages.size > 0 ? Array.from(languages.values())[0] : null,
      hasSubtitles: subtitles,
      isMultiLanguage: languages.size > 1
    };
  }

  /**
   * Format languages for display
   */
  formatLanguages(detected) {
    if (!detected || !detected.languages || detected.languages.length === 0) {
      return 'Unknown';
    }

    const langNames = detected.languages.map(l => l.name);

    if (detected.hasSubtitles) {
      return `${langNames.join(' + ')} (Subtitled)`;
    }

    return langNames.join(' + ');
  }

  /**
   * Get language code for API/database storage
   */
  getLanguageCode(detected) {
    if (!detected || !detected.primary) {
      return null;
    }
    return detected.primary.code;
  }

  /**
   * Get all language codes
   */
  getAllLanguageCodes(detected) {
    if (!detected || !detected.languages) {
      return [];
    }
    return detected.languages.map(l => l.code);
  }
}

module.exports = LanguageDetector;

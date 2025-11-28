# Contributing to Video Crawler

Thank you for considering contributing to the Video Crawler project! This guide will help you maintain code quality and documentation consistency.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Development Workflow](#development-workflow)
3. [Code Standards](#code-standards)
4. [Documentation Requirements](#documentation-requirements)
5. [Testing Guidelines](#testing-guidelines)
6. [Pull Request Process](#pull-request-process)
7. [Common Tasks](#common-tasks)

---

## Getting Started

### Prerequisites

- Node.js 14+ and npm
- MySQL or SQLite database
- Git for version control
- TMDB API key (for poster features)

### Initial Setup

```bash
# Clone the repository
git clone <repository-url>
cd video-crawler

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your configuration
nano .env

# Run database migrations
node migrate-add-poster-columns.js

# Start the server
npm start
```

### Project Structure

```
video-crawler/
├── .claude/                    # Development guidelines and checklists
│   ├── project-checklist.md   # Master checklist for changes
│   └── documentation-workflow.md # Workflow guide
├── database/
│   └── schema.sql             # Complete database schema (SOURCE OF TRUTH)
├── services/                  # Core business logic
│   ├── database.js            # Database abstraction layer
│   ├── tmdbService.js         # TMDB API integration
│   ├── httpCrawler.js         # HTTP crawler
│   └── ftpCrawler.js          # FTP crawler
├── public/                    # Static assets
│   └── posters/               # Downloaded TMDB posters
├── migrate-*.js               # Database migration scripts
├── server.js                  # Express server and API
└── *.md                       # Documentation files
```

---

## Development Workflow

### The Golden Rule

**If you change code, you MUST change documentation. No exceptions.**

### Before Making Changes

1. **Review the checklist**
   ```bash
   cat .claude/project-checklist.md
   ```

2. **Identify your change type:**
   - Database schema change
   - API endpoint change
   - Configuration change
   - New feature
   - File structure change
   - Bug fix

3. **Follow the workflow** for your change type in `.claude/documentation-workflow.md`

### During Development

1. **Create a feature branch** (if using git workflow)
   ```bash
   git checkout -b feature/descriptive-name
   ```

2. **Make your changes** following code standards below

3. **Update documentation** as you go (don't leave it for the end)

4. **Test thoroughly** before committing

### After Development

1. **Review the checklist** again
2. **Run verification checks** (see below)
3. **Commit with descriptive messages**
4. **Create pull request** if applicable

---

## Code Standards

### JavaScript Style Guide

#### General Principles

- Use ES6+ features where appropriate
- Prefer `const` over `let`, avoid `var`
- Use async/await over raw promises
- Add JSDoc comments to all functions
- Handle errors explicitly (no silent failures)
- Log important operations for debugging

#### Function Documentation

```javascript
/**
 * Search for a movie on TMDB
 * @param {string} title - Movie title to search for
 * @param {number} [year] - Optional release year for better matching
 * @returns {Promise<Object|null>} TMDB movie object or null if not found
 */
async function searchMovie(title, year) {
  // Implementation
}
```

#### Error Handling

```javascript
// Good: Explicit error handling
try {
  const result = await someAsyncOperation();
  return result;
} catch (error) {
  console.error('Operation failed:', error.message);
  return null;
}

// Bad: Silent failure
const result = await someAsyncOperation().catch(() => null);
```

#### Database Queries

```javascript
// Always support both MySQL and SQLite
function getVideosWithoutPosters(limit) {
  if (dbType === 'mysql') {
    return getVideosWithoutPostersMySQL(limit);
  } else {
    return getVideosWithoutPostersSQLite(limit);
  }
}

// Separate implementations
function getVideosWithoutPostersMySQL(limit) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM discovered_videos WHERE ... LIMIT ?`;
    mysqlConnection.query(sql, [limit], (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });
}

function getVideosWithoutPostersSQLite(limit) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM discovered_videos WHERE ... LIMIT ?`;
    sqliteDb.all(sql, [limit], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}
```

#### API Endpoints

```javascript
// RESTful design with proper error handling
app.post('/api/resource', async (req, res) => {
  try {
    // 1. Validate input
    const { requiredField } = req.body;
    if (!requiredField) {
      return res.status(400).json({
        success: false,
        error: 'requiredField is required'
      });
    }

    // 2. Perform operation
    const result = await performOperation(requiredField);

    // 3. Return consistent response
    res.json({
      success: true,
      data: result
    });

  } catch (error) {
    console.error('API error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});
```

#### Configuration

```javascript
// Always provide defaults and validate
const config = {
  port: parseInt(process.env.PORT) || 3000,
  dbType: process.env.DB_TYPE || 'sqlite',
  tmdbApiKey: process.env.TMDB_API_KEY
};

// Validate required config on startup
if (!config.tmdbApiKey) {
  console.error('ERROR: TMDB_API_KEY is required in .env');
  process.exit(1);
}
```

### File Naming Conventions

- **Services:** `camelCase.js` (e.g., `tmdbService.js`, `httpCrawler.js`)
- **Migration scripts:** `migrate-descriptive-name.js` (e.g., `migrate-add-poster-columns.js`)
- **Test files:** `test-feature.js` (e.g., `test-tmdb.js`)
- **Documentation:** `SCREAMING_SNAKE_CASE.md` (e.g., `README.md`, `CONTRIBUTING.md`)

### Git Commit Messages

Follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

```
type(scope): brief description

Detailed explanation if needed

- List of changes
- One per line
```

**Types:**
- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation only
- `refactor:` - Code restructuring
- `test:` - Adding tests
- `chore:` - Maintenance tasks

**Examples:**

```
feat(posters): Add automatic poster download after crawl

- Implemented downloadPostersForCrawl function
- Added hooks to crawl completion endpoints
- Updated schema.sql with poster columns
- Created AUTO_POSTER_DOWNLOAD_README.md
```

```
fix(database): Prevent infinite retries for unavailable posters

Changed query to exclude both 'failed' AND 'unavailable' status
instead of only 'failed'. This prevents videos with no TMDB
match from being checked repeatedly.

Modified: services/database.js lines 1217, 1241
```

```
docs(schema): Update schema.sql with complete current structure

Added missing tables and columns:
- poster columns in discovered_videos
- complete video_series table
- crawled_pages table
```

---

## Documentation Requirements

### What Must Be Updated

Use this quick reference based on your change type:

| Change Type | Required Documentation Updates |
|-------------|-------------------------------|
| **Database schema** | `schema.sql`, migration script, `database.js`, feature README, PROJECT_PLAN |
| **API endpoint** | Feature README or main README, PROJECT_PLAN, curl examples |
| **Environment variable** | `.env`, `.env.example`, README config section |
| **New feature** | Implementation files, PROJECT_PLAN, feature README, main README |
| **File move/rename** | All import statements, README file structure, PROJECT_PLAN |
| **Bug fix** | Code comments, tests, README troubleshooting (if user-facing) |

### Documentation Standards

#### README Files

- Keep main `README.md` focused on getting started and high-level features
- Create separate README files for complex features (e.g., `POSTER_SYSTEM_README.md`)
- Include: Overview, Setup, Usage, Configuration, Troubleshooting
- Use clear headings and table of contents
- Provide code examples and curl commands

#### Code Comments

```javascript
// Good: Explains WHY, not WHAT
// Mark as 'unavailable' to prevent infinite retries for videos
// that don't exist in TMDB database
poster_status: 'unavailable'

// Bad: States the obvious
// Set poster_status to unavailable
poster_status: 'unavailable'
```

#### Schema Comments

```sql
-- Good: Explains purpose and relationships
-- TMDB Poster Integration (Added: 2025-11-28)
tmdb_id VARCHAR(50),                        -- The Movie Database ID
local_poster_path VARCHAR(500),             -- Path to local poster (e.g., /posters/movies/123_456.jpg)
poster_status VARCHAR(50) DEFAULT 'pending',-- 'pending', 'downloaded', 'failed', 'unavailable'
```

### The Documentation Hierarchy

**Must Always Update (Critical):**
1. Source code (implementation)
2. `database/schema.sql` (for database changes)
3. `.env.example` (for new config)

**Should Update (Important):**
4. Feature-specific README
5. `VIDEO_CRAWLER_PROJECT_PLAN.md`
6. Main `README.md` (if user-facing)

**May Update (Nice to have):**
7. CHANGELOG.md
8. Code comments
9. Tests

---

## Testing Guidelines

### Manual Testing Checklist

Before committing changes, test:

- [ ] Server starts without errors
- [ ] All modified endpoints work correctly
- [ ] Database operations succeed
- [ ] Error cases are handled gracefully
- [ ] No sensitive data in logs
- [ ] Configuration changes work with .env

### Testing Commands

```bash
# Test server startup
node server.js

# Test syntax
node --check server.js

# Test database connection
node -e "const db = require('./services/database'); console.log('DB OK')"

# Test TMDB integration
node test-tmdb.js

# Test specific functionality
node download-posters.js  # For poster system
```

### Test Data

- Use test FTP servers or mock data
- Never use production databases for testing
- Clean up test data after testing
- Don't commit test credentials

---

## Pull Request Process

### Before Submitting

1. **Review checklist**
   ```bash
   cat .claude/project-checklist.md
   ```

2. **Verify documentation sync**
   - If you changed database: `schema.sql` updated?
   - If you added config: `.env.example` updated?
   - If you added endpoint: README has API docs?

3. **Self-review your changes**
   ```bash
   git diff
   ```

4. **Test everything works**

### PR Template

```markdown
## Description
Brief description of what this PR does

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Documentation update
- [ ] Refactoring
- [ ] Database schema change

## Changes Made
- List specific files/features changed
- One per line

## Documentation Updated
- [ ] schema.sql (if database changes)
- [ ] .env.example (if config changes)
- [ ] README or feature README
- [ ] PROJECT_PLAN.md
- [ ] Code comments

## Testing Done
- Describe how you tested
- List test cases covered

## Related Issues
Closes #123 (if applicable)
```

### Review Checklist

Reviewers should verify:

- [ ] Code follows style guide
- [ ] All required documentation updated (use `.claude/project-checklist.md`)
- [ ] No sensitive data committed
- [ ] Error handling is appropriate
- [ ] Changes are tested
- [ ] Commit messages are clear

---

## Common Tasks

### Adding a Database Column

1. Update `database/schema.sql` with ALTER TABLE statement
2. Create `migrate-add-column.js` migration script
3. Run migration: `node migrate-add-column.js`
4. Update `services/database.js` with new queries
5. Update feature README
6. Update PROJECT_PLAN

**See:** `.claude/documentation-workflow.md` → "Workflow 1: Database Schema Changes"

### Adding an API Endpoint

1. Implement in `server.js` with validation and error handling
2. Test with curl
3. Document in README API section with examples
4. Update PROJECT_PLAN
5. Update frontend if needed

**See:** `.claude/documentation-workflow.md` → "Workflow 2: API Endpoint Changes"

### Adding Environment Variable

1. Add to `.env` with actual value
2. **IMMEDIATELY** add to `.env.example` with placeholder
3. Use in code with fallback default
4. Document in README configuration section
5. Update PROJECT_PLAN

**See:** `.claude/documentation-workflow.md` → "Workflow 3: Configuration Changes"

### Creating a New Service

1. Create file in `services/` directory
2. Add JSDoc comments to exported functions
3. Handle both MySQL and SQLite if database-related
4. Export functions at bottom
5. Document in PROJECT_PLAN architecture section
6. Add usage examples in README

### Moving Files

1. Use `git mv` to preserve history
2. Update ALL import statements (search codebase)
3. Update README file structure section
4. Update PROJECT_PLAN structure section
5. Test server still starts

---

## Security Guidelines

### What NEVER to Commit

- API keys, passwords, database credentials
- `.env` file with real values (use `.env.example` instead)
- Private keys, certificates
- User data or real database exports
- Session tokens

### Security Checklist

- [ ] No hardcoded credentials in code
- [ ] `.env` is in `.gitignore`
- [ ] `.env.example` has placeholders only
- [ ] Sensitive data is logged securely (masked)
- [ ] User input is validated
- [ ] SQL queries use parameterization (not string concatenation)
- [ ] Error messages don't expose internal details

### Handling Secrets

```javascript
// Good: Use environment variables
const apiKey = process.env.TMDB_API_KEY;

// Bad: Hardcoded
const apiKey = 'abc123def456';

// Good: Masked logging
console.log('API Key:', apiKey.slice(0, 4) + '...' + apiKey.slice(-4));

// Bad: Exposed in logs
console.log('API Key:', apiKey);
```

---

## Database Migrations

### Migration Best Practices

1. **Always create migration scripts** for schema changes
2. **Test on clean database** before committing
3. **Support both MySQL and SQLite** if applicable
4. **Include error handling** and rollback info
5. **Update schema.sql first** (it's the source of truth)

### Migration Template

```javascript
#!/usr/bin/env node
require('dotenv').config({ override: true });
const db = require('./services/database');

async function migrate() {
  console.log('🔄 Database Migration: Description');
  console.log('='.repeat(80));

  try {
    // Show current connection
    console.log(`✓ Connected to: ${process.env.DB_NAME}@${process.env.DB_HOST}`);

    // Perform migration
    await db.runMigration(`
      ALTER TABLE table_name
      ADD COLUMN new_column VARCHAR(255);
    `);
    console.log('✓ Migration complete');

    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  }
}

migrate();
```

---

## Performance Considerations

### Database Queries

- Use indexes for frequently queried columns
- Limit result sets with LIMIT clause
- Use SELECT with specific columns (avoid SELECT *)
- Close database connections properly

### API Rate Limiting

- Respect external API limits (e.g., TMDB: 40 req/10 sec)
- Implement delays between requests
- Cache results when possible
- Handle rate limit errors gracefully

### File Storage

- Clean up old/orphaned files periodically
- Monitor disk space usage
- Use appropriate image sizes
- Consider CDN for production

---

## Troubleshooting Development Issues

### Server Won't Start

```bash
# Check syntax errors
node --check server.js

# Check environment variables
cat .env

# Check database connection
node -e "const db = require('./services/database'); console.log('OK')"

# Check port availability
lsof -i :3000
```

### Database Errors

```bash
# Verify schema matches code
mysql -u user -p database_name -e "DESCRIBE discovered_videos;"

# Check migrations ran
ls migrate-*.js

# Test database functions
node -e "const db = require('./services/database'); db.testFunction()"
```

### Import/Module Errors

```bash
# Check file exists
ls -la path/to/file.js

# Check all imports
grep -r "require.*file-name" .

# Verify exports
tail services/database.js  # Should have module.exports
```

---

## Resources

### Project Documentation

- `.claude/project-checklist.md` - Master checklist for changes
- `.claude/documentation-workflow.md` - Step-by-step workflows
- `VIDEO_CRAWLER_PROJECT_PLAN.md` - Complete project architecture
- `POSTER_SYSTEM_README.md` - TMDB poster system guide
- `AUTO_POSTER_DOWNLOAD_README.md` - Automatic poster downloads

### External Resources

- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [Express.js Guide](https://expressjs.com/en/guide/routing.html)
- [TMDB API Docs](https://developer.themoviedb.org/docs)
- [MySQL Documentation](https://dev.mysql.com/doc/)
- [Conventional Commits](https://www.conventionalcommits.org/)

---

## Getting Help

### Before Asking for Help

1. Check the troubleshooting section above
2. Review relevant README files
3. Search for similar issues in git history
4. Review the project checklist and workflows

### How to Ask

When asking for help, provide:

1. What you're trying to do
2. What you've tried
3. Exact error messages
4. Relevant code snippets
5. Your environment (Node version, DB type, etc.)

---

## License

[Your license here]

---

**Remember:** Quality over speed. Take time to document properly. Your future self (and contributors) will thank you!

**Last Updated:** 2025-11-28

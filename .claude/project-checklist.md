# Project Documentation Checklist

This checklist ensures all documentation stays in sync whenever code changes are made.

**IMPORTANT**: Before committing ANY changes, review this checklist and update all relevant files.

---

## Change Type Decision Tree

Use this decision tree to determine which documentation needs updating:

```
Did you change...
├─ Database Schema?          → See "Database Changes"
├─ API Endpoints?            → See "API Changes"
├─ Environment Variables?    → See "Configuration Changes"
├─ Docker Configuration?     → See "Docker Changes"
├─ New Feature/Functionality? → See "Feature Changes"
├─ File Structure?           → See "File Structure Changes"
└─ Bug Fix Only?             → See "Bug Fixes"
```

---

## 1. Database Changes

**Triggers**: Any change to database tables, columns, indexes, or constraints

### Required Updates:

- [ ] **`database/schema.sql`** - CRITICAL: Update SQL schema definition
  - Add new tables with complete CREATE TABLE statements
  - Add new columns with ALTER TABLE statements
  - Add indexes, foreign keys, constraints
  - Add SQL comments explaining purpose
  - Maintain proper order (create tables before references)

- [ ] **Migration script** - Create if needed
  - `migrate-*.js` file for live database updates
  - Include both MySQL and SQLite versions if applicable
  - Test migration on clean database
  - Document rollback procedure

- [ ] **`services/database.js`** - Update query methods
  - Add new database functions for new tables/columns
  - Update existing queries if schema changed
  - Maintain both MySQL and SQLite compatibility
  - Add JSDoc comments

- [ ] **README files** - Update relevant documentation
  - Main `README.md` if public-facing change
  - Feature-specific README (e.g., `POSTER_SYSTEM_README.md`)
  - `VIDEO_CRAWLER_PROJECT_PLAN.md` database section

- [ ] **Test files** - Update or create tests
  - Test new database functions
  - Verify migration works correctly
  - Test both MySQL and SQLite if applicable

---

## 2. API Changes

**Triggers**: New endpoints, modified request/response formats, new query parameters

### Required Updates:

- [ ] **`server.js`** - Implement endpoint
  - Add route handler
  - Add input validation
  - Add error handling
  - Add logging

- [ ] **API Documentation**
  - Update relevant README with endpoint details
  - Document request format (method, headers, body)
  - Document response format (success/error)
  - Add example curl commands
  - Add example responses

- [ ] **`VIDEO_CRAWLER_PROJECT_PLAN.md`** - Update API section
  - Add to API endpoint list
  - Document purpose and use case
  - Note any breaking changes

- [ ] **Frontend files** - If public API
  - Update `findings.html` or other UI files
  - Update JavaScript API calls
  - Add error handling for new endpoints

- [ ] **Postman/API tests** - If applicable
  - Add test cases for new endpoint
  - Update existing tests if breaking change

---

## 3. Configuration Changes

**Triggers**: New environment variables, changed defaults, new config options

### Required Updates:

- [ ] **`.env`** - Add new variables
  - Add with sensible defaults
  - Group related variables together
  - Add inline comments if complex

- [ ] **`.env.example`** - Create/update template
  - Mirror all variables from `.env`
  - Use placeholder values (never real credentials)
  - Add comments explaining each variable
  - Indicate which are required vs optional

- [ ] **`docker-compose.yml`** - CRITICAL: Add to Docker environment
  - Add new variable to `app` service `environment` section
  - Maintain alphabetical or logical grouping
  - Add inline comment explaining purpose
  - Use same default value as `.env.example`
  - Consider if variable needed in other services (mysql, phpmyadmin)

- [ ] **README files** - Document configuration
  - Main `README.md` setup section
  - Feature-specific README configuration sections
  - Explain what each variable controls
  - Provide example values
  - Note any dependencies between variables
  - Document Docker-specific configuration if different

- [ ] **`server.js` or service files** - Use new config
  - Read from `process.env.VARIABLE_NAME`
  - Provide fallback defaults
  - Validate required variables on startup
  - Log configuration on startup (mask secrets)

- [ ] **`VIDEO_CRAWLER_PROJECT_PLAN.md`** - Update config section

---

## 4. Docker Changes

**Triggers**: Changes to Docker configuration, container setup, or deployment

### Required Updates:

- [ ] **`docker-compose.yml`** - Update service configuration
  - Add/modify environment variables in `environment` section
  - Update ports if service ports changed
  - Update volumes if new directories need persistence
  - Update healthchecks if database/service behavior changed
  - Update depends_on if service dependencies changed
  - Add inline comments for complex configurations

- [ ] **`Dockerfile`** - Update build configuration
  - Update base image version if needed
  - Add new system dependencies (RUN apk add...)
  - Update NODE_ENV handling if environment logic changed
  - Update EXPOSE if port changed
  - Update CMD if startup command changed

- [ ] **`docker-start.sh`** - Update startup script (if exists)
  - Add initialization steps if needed
  - Update environment variable validation
  - Add database migration calls if needed
  - Update health check logic

- [ ] **`.dockerignore`** - Update if needed
  - Exclude new build artifacts
  - Exclude new development files
  - Keep image size minimal

- [ ] **README files** - Update Docker documentation
  - Main `README.md` Docker section
  - Update docker-compose commands if changed
  - Document new environment variables
  - Update port mappings documentation
  - Add troubleshooting for Docker-specific issues

- [ ] **`.env.example`** - Sync with docker-compose.yml
  - Ensure all Docker environment variables are documented
  - Note which variables are Docker-specific
  - Document default values used in docker-compose.yml

- [ ] **Test Docker build** - Verify changes work
  - Run `npm run docker:clean` to clean old containers
  - Run `npm run docker:prod` or `docker:dev` to test build
  - Verify all services start correctly
  - Test application functionality in containers
  - Check logs: `docker-compose logs app`

---

## 5. Feature Changes

**Triggers**: New functionality, changed behavior, new services/modules

### Required Updates:

- [ ] **`VIDEO_CRAWLER_PROJECT_PLAN.md`** - Update implementation status
  - Mark feature as implemented (✅)
  - Add to feature list
  - Document architecture decisions
  - Update progress tracking

- [ ] **Feature README** - Create or update
  - Create dedicated README if substantial (e.g., `AUTO_POSTER_DOWNLOAD_README.md`)
  - Include: Overview, Setup, Usage, Configuration, Troubleshooting
  - Add flow diagrams if complex
  - Include code examples

- [ ] **Main `README.md`** - Update if user-facing
  - Add to features list
  - Update setup instructions
  - Add to usage examples
  - Update screenshots if UI changed

- [ ] **Code comments** - Document implementation
  - Add JSDoc comments to functions
  - Explain complex logic with inline comments
  - Document parameters and return values
  - Add usage examples in comments

- [ ] **Dependencies** - If new packages added
  - Update `package.json`
  - Run `npm install` and commit `package-lock.json`
  - Document why dependency was added
  - Check for security vulnerabilities

---

## 6. File Structure Changes

**Triggers**: New directories, moved files, renamed files, new services

### Required Updates:

- [ ] **Directory structure docs** - Update tree diagrams
  - Update README file structure sections
  - Update `VIDEO_CRAWLER_PROJECT_PLAN.md` structure
  - Maintain ASCII tree format for consistency

- [ ] **Import statements** - Update references
  - Update all `require()` or `import` statements
  - Search codebase for old paths
  - Test that nothing breaks

- [ ] **`.gitignore`** - Update if needed
  - Add new build directories
  - Add new cache directories
  - Don't commit sensitive files

- [ ] **Static file serving** - If public assets
  - Update Express static middleware
  - Verify files accessible via URL
  - Update frontend references

---

## 7. Bug Fixes

**Triggers**: Code changes that fix bugs without adding features

### Required Updates:

- [ ] **Code comments** - Add explanation
  - Document what the bug was
  - Explain why the fix works
  - Reference issue number if applicable

- [ ] **Changelog** - Log the fix (if maintained)
  - Describe bug and fix
  - Note affected versions
  - Credit reporter if external

- [ ] **Tests** - Add regression test
  - Create test that would catch this bug
  - Verify fix resolves issue
  - Prevent future regressions

- [ ] **README** - Update only if user-facing
  - Remove outdated workarounds
  - Update known issues section
  - Update troubleshooting if applicable

---

## 8. Special Cases

### Adding a new service/module

- [ ] Create service file in `services/` directory
- [ ] Add JSDoc comments for all exported functions
- [ ] Create test file in `tests/` (if test suite exists)
- [ ] Document in `VIDEO_CRAWLER_PROJECT_PLAN.md` architecture section
- [ ] Add usage examples in README or dedicated docs
- [ ] Export from service and import where needed

### Adding new npm scripts

- [ ] Add to `package.json` scripts section
- [ ] Document in README "Available Scripts" section
- [ ] Add description of what script does
- [ ] Include example usage
- [ ] Note any required environment variables

### Adding new crawler functionality

- [ ] Update `services/httpCrawler.js` or `services/ftpCrawler.js`
- [ ] Update `VIDEO_CRAWLER_PROJECT_PLAN.md` crawler section
- [ ] Add configuration options if needed (see #3)
- [ ] Update API docs if endpoint behavior changes
- [ ] Test with real FTP/HTTP sources

---

## Pre-Commit Checklist

Before committing any changes:

- [ ] Run tests: `npm test` (if test suite exists)
- [ ] Check for syntax errors: `node --check server.js`
- [ ] Verify environment variables: Check `.env.example` is updated
- [ ] Review this checklist for your change type
- [ ] Update all relevant documentation files
- [ ] Check for hardcoded values that should be config
- [ ] Check for sensitive data (API keys, passwords)
- [ ] Review git diff to ensure no unintended changes
- [ ] Update VERSION or CHANGELOG if maintained

---

## Quick Reference: What to Update When

| Change Type | Must Update | Should Update | May Update |
|-------------|-------------|---------------|------------|
| **New DB Table** | schema.sql, database.js, migration script | PROJECT_PLAN, feature README | Main README |
| **New DB Column** | schema.sql, database.js, migration script | Feature README, PROJECT_PLAN | Main README |
| **New API Endpoint** | server.js, API docs | PROJECT_PLAN, feature README | Postman tests |
| **New ENV Variable** | .env, .env.example, docker-compose.yml, README | Feature README, PROJECT_PLAN | - |
| **Docker Config Change** | docker-compose.yml or Dockerfile | README Docker section, .env.example | docker-start.sh |
| **New Feature** | Implementation files, PROJECT_PLAN | Feature README, main README | .env for config |
| **New Directory** | File structure docs | PROJECT_PLAN | README |
| **Bug Fix** | Code + comments | Tests | README if user-facing |
| **New NPM Package** | package.json | README dependencies section | PROJECT_PLAN |

---

## Documentation Hierarchy

### Must Always Update (Critical):
1. **Source code** - The actual implementation
2. **`database/schema.sql`** - If database changes
3. **`.env.example`** - If new config added

### Should Update (Important):
4. **Feature README** - For feature-specific changes
5. **`VIDEO_CRAWLER_PROJECT_PLAN.md`** - For architecture/status
6. **Main `README.md`** - For user-facing changes

### May Update (Nice to have):
7. **CHANGELOG.md** - Version history
8. **Code comments** - Implementation details
9. **Tests** - Automated validation

---

## Common Mistakes to Avoid

- Updating `.env` but forgetting `.env.example`
- **Adding environment variables but forgetting `docker-compose.yml`**
- **Changing Docker configuration without testing Docker build**
- **Not syncing environment variables between .env.example and docker-compose.yml**
- Adding database columns without updating `schema.sql`
- Creating new tables without migration script
- Changing API response format without updating docs
- Adding features without updating PROJECT_PLAN
- Hardcoding values that should be environment variables
- Committing sensitive data (API keys, passwords, DB credentials)
- Moving files without updating imports
- Changing behavior without updating README troubleshooting
- Adding dependencies without documenting why
- **Modifying ports without updating both Dockerfile EXPOSE and docker-compose.yml ports**
- **Adding new directories without updating docker-compose.yml volumes (if persistence needed)**

---

## Template Sections for Documentation

### For Feature README:
```markdown
# Feature Name

## Overview
Brief description

## Implementation Status
✅ Completed / 🚧 In Progress / ⏳ Planned

## Setup
Installation/migration steps

## Configuration
Environment variables

## Usage
Examples and API calls

## Architecture
How it works

## Troubleshooting
Common issues and solutions

## Testing
How to test

## Performance
Metrics and considerations
```

### For schema.sql:
```sql
-- Table Name: table_name
-- Purpose: Brief description
-- Related: Other tables it references
CREATE TABLE IF NOT EXISTS table_name (
    id INT AUTO_INCREMENT PRIMARY KEY,
    column_name VARCHAR(255) NOT NULL,  -- Description
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_column (column_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### For API Documentation:
```markdown
#### Endpoint Name
**Method:** POST/GET/etc
**Path:** `/api/endpoint`
**Purpose:** What it does

**Request:**
```json
{
  "param": "value"
}
```

**Response:**
```json
{
  "success": true,
  "data": {}
}
```

**Example:**
```bash
curl -X POST http://localhost:3000/api/endpoint \
  -H "Content-Type: application/json" \
  -d '{"param": "value"}'
```
```

---

## Workflow Integration

### When starting a new feature:
1. Review this checklist
2. Plan which files need updating
3. Create feature branch if using git
4. Implement feature
5. Update documentation (use this checklist)
6. Test everything
7. Review checklist again before commit

### When reviewing pull requests:
1. Check implementation
2. Use this checklist to verify documentation updates
3. Ensure schema.sql matches migrations
4. Verify .env.example has new variables
5. Check README updates are accurate

---

**Last Updated:** 2025-11-28
**Maintainer:** Project team
**Purpose:** Prevent documentation drift and ensure consistency

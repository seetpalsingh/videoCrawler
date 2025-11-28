# Documentation Workflow Guide

This guide provides step-by-step workflows for keeping documentation in sync with code changes.

---

## Quick Start

**Before making ANY change:**
```bash
# 1. Review the checklist
cat .claude/project-checklist.md

# 2. Identify your change type (database, API, config, etc.)

# 3. Follow the workflow below for that change type

# 4. Update all required files before committing
```

---

## Workflow 1: Database Schema Changes

### Scenario: Adding a new table or column

**Step-by-step:**

1. **Plan the change**
   - [ ] Identify what columns/tables you need
   - [ ] Check if similar patterns exist in codebase
   - [ ] Determine data types and constraints

2. **Update schema.sql FIRST**
   ```bash
   # Edit database/schema.sql
   nano database/schema.sql
   ```
   - [ ] Add complete CREATE TABLE or ALTER TABLE statement
   - [ ] Include all indexes, constraints, foreign keys
   - [ ] Add SQL comments explaining purpose
   - [ ] Place in logical order (related tables together)

3. **Create migration script**
   ```bash
   # Create migration file
   touch migrate-add-feature-name.js
   ```
   - [ ] Copy template from existing migration
   - [ ] Add both MySQL and SQLite versions
   - [ ] Include error handling
   - [ ] Test on clean database

4. **Run migration**
   ```bash
   # Test migration
   node migrate-add-feature-name.js
   ```
   - [ ] Verify success messages
   - [ ] Check database with SQL client
   - [ ] Confirm all columns/indexes created

5. **Update database.js**
   ```bash
   # Edit services/database.js
   nano services/database.js
   ```
   - [ ] Add new query functions (getX, updateX, deleteX)
   - [ ] Include both MySQL and SQLite implementations
   - [ ] Add JSDoc comments
   - [ ] Export new functions

6. **Update documentation**
   - [ ] Update feature README if applicable
   - [ ] Update `VIDEO_CRAWLER_PROJECT_PLAN.md` database section
   - [ ] Add usage examples in README

7. **Test everything**
   ```bash
   # Test database functions
   node test-database.js  # If exists

   # Or manual test
   node -e "const db = require('./services/database'); db.yourNewFunction().then(console.log)"
   ```

### Dependency Map for Database Changes:

```
Database Change
    ↓
    ├─ database/schema.sql ...................... [CRITICAL - Always update]
    ├─ migrate-*.js ............................. [Required - New migration]
    ├─ services/database.js ..................... [Required - New functions]
    ├─ Feature README ........................... [Important - Document usage]
    ├─ VIDEO_CRAWLER_PROJECT_PLAN.md ............ [Important - Architecture]
    └─ Main README .............................. [If user-facing]
```

---

## Workflow 2: API Endpoint Changes

### Scenario: Adding a new API endpoint

**Step-by-step:**

1. **Design the endpoint**
   - [ ] Choose HTTP method (GET/POST/PUT/DELETE)
   - [ ] Define URL pattern (`/api/resource/:id`)
   - [ ] Plan request body structure
   - [ ] Plan response format

2. **Implement in server.js**
   ```bash
   nano server.js
   ```
   - [ ] Add route handler
   - [ ] Add input validation
   - [ ] Add error handling with try/catch
   - [ ] Add logging for debugging
   - [ ] Return consistent JSON format

3. **Test the endpoint**
   ```bash
   # Start server
   npm start

   # In another terminal, test with curl
   curl -X POST http://localhost:3000/api/endpoint \
     -H "Content-Type: application/json" \
     -d '{"param": "value"}'
   ```

4. **Document in README**
   - [ ] Add to API reference section
   - [ ] Include method, path, purpose
   - [ ] Document request format with example
   - [ ] Document response format with example
   - [ ] Add curl command example
   - [ ] Note any authentication requirements

5. **Update PROJECT_PLAN**
   ```bash
   nano VIDEO_CRAWLER_PROJECT_PLAN.md
   ```
   - [ ] Add to API endpoints list
   - [ ] Mark as implemented (✅)
   - [ ] Note any dependencies

6. **Update frontend if needed**
   - [ ] Add JavaScript API call
   - [ ] Add UI elements if needed
   - [ ] Add error handling
   - [ ] Test user flow

### Dependency Map for API Changes:

```
New API Endpoint
    ↓
    ├─ server.js ................................ [Required - Implementation]
    ├─ Feature README or Main README ............ [Required - API docs]
    ├─ VIDEO_CRAWLER_PROJECT_PLAN.md ............ [Important - Status tracking]
    ├─ findings.html or UI files ................ [If user-facing]
    └─ Postman collection ....................... [If maintained]
```

---

## Workflow 3: Configuration Changes

### Scenario: Adding a new environment variable

**Step-by-step:**

1. **Add to .env**
   ```bash
   nano .env
   ```
   - [ ] Add variable with actual value
   - [ ] Group with related variables
   - [ ] Add inline comment if complex

2. **Add to .env.example IMMEDIATELY**
   ```bash
   nano .env.example
   ```
   - [ ] Copy variable name exactly
   - [ ] Use placeholder value (NEVER real secrets)
   - [ ] Add comment explaining purpose
   - [ ] Mark as required or optional

3. **Use in code**
   ```javascript
   // In server.js or service file
   const myConfig = process.env.MY_CONFIG || 'default_value';

   // Validate on startup if required
   if (!process.env.REQUIRED_CONFIG) {
     console.error('ERROR: REQUIRED_CONFIG not set in .env');
     process.exit(1);
   }
   ```

4. **Document in README**
   - [ ] Add to Configuration section
   - [ ] Explain what it controls
   - [ ] Provide example values
   - [ ] Note default if any
   - [ ] Indicate if required vs optional

5. **Update PROJECT_PLAN**
   - [ ] Add to configuration section
   - [ ] Note any dependencies with other config

### Dependency Map for Config Changes:

```
New Environment Variable
    ↓
    ├─ .env ..................................... [Required - Actual value]
    ├─ .env.example ............................. [CRITICAL - Template]
    ├─ README.md or Feature README .............. [Required - Documentation]
    ├─ server.js or service file ................ [Required - Usage]
    └─ VIDEO_CRAWLER_PROJECT_PLAN.md ............ [Important - Config section]
```

---

## Workflow 4: Feature Implementation

### Scenario: Adding a new feature

**Step-by-step:**

1. **Plan the feature**
   - [ ] Review `VIDEO_CRAWLER_PROJECT_PLAN.md`
   - [ ] Identify dependencies
   - [ ] Break into subtasks
   - [ ] Estimate file changes needed

2. **Update PROJECT_PLAN status**
   ```bash
   nano VIDEO_CRAWLER_PROJECT_PLAN.md
   ```
   - [ ] Mark as "🚧 In Progress"
   - [ ] Add implementation notes
   - [ ] List files to be created/modified

3. **Implement the feature**
   - [ ] Create new files if needed
   - [ ] Modify existing files
   - [ ] Add JSDoc comments
   - [ ] Include error handling
   - [ ] Add logging for debugging

4. **Create feature README** (if substantial)
   ```bash
   touch FEATURE_NAME_README.md
   ```
   - [ ] Use template from project-checklist.md
   - [ ] Include: Overview, Setup, Usage, Config, Troubleshooting
   - [ ] Add flow diagrams if complex
   - [ ] Include code examples

5. **Update main README** (if user-facing)
   - [ ] Add to features list
   - [ ] Update setup instructions
   - [ ] Add usage examples
   - [ ] Update screenshots if UI changed

6. **Update PROJECT_PLAN completion**
   - [ ] Mark as "✅ Implemented"
   - [ ] Add completion date
   - [ ] Note any deviations from plan

7. **Test thoroughly**
   - [ ] Test happy path
   - [ ] Test error cases
   - [ ] Test edge cases
   - [ ] Test with real data

### Dependency Map for Feature Changes:

```
New Feature
    ↓
    ├─ Implementation files ..................... [Required - Code]
    ├─ VIDEO_CRAWLER_PROJECT_PLAN.md ............ [Required - Status]
    ├─ FEATURE_README.md ........................ [Important - If substantial]
    ├─ Main README.md ........................... [Important - If user-facing]
    ├─ .env + .env.example ...................... [If config needed]
    ├─ database/schema.sql + migration .......... [If database changes]
    └─ Tests .................................... [Recommended]
```

---

## Workflow 5: File Structure Changes

### Scenario: Moving or creating new directories

**Step-by-step:**

1. **Plan the structure**
   - [ ] Determine new directory layout
   - [ ] Identify files to move
   - [ ] Check for import dependencies

2. **Create directories**
   ```bash
   mkdir -p path/to/new/directory
   ```

3. **Move files**
   ```bash
   git mv old/path/file.js new/path/file.js
   # Or if not using git:
   mv old/path/file.js new/path/file.js
   ```

4. **Update all imports**
   ```bash
   # Search for old paths
   grep -r "old/path" .

   # Update each file with correct new path
   ```

5. **Update documentation tree diagrams**
   - [ ] Update README.md file structure
   - [ ] Update PROJECT_PLAN.md structure section
   - [ ] Maintain ASCII tree format

6. **Update .gitignore if needed**
   - [ ] Add new build/cache directories
   - [ ] Remove obsolete entries

7. **Test everything**
   ```bash
   # Test server starts
   node server.js

   # Check for import errors
   node --check server.js
   ```

### Dependency Map for File Structure Changes:

```
File/Directory Move
    ↓
    ├─ All files with imports ................... [CRITICAL - Update paths]
    ├─ README.md ................................ [Required - File structure]
    ├─ VIDEO_CRAWLER_PROJECT_PLAN.md ............ [Required - Structure section]
    ├─ .gitignore ............................... [If new directories]
    └─ Static file serving ...................... [If public/ changes]
```

---

## Workflow 6: Bug Fixes

### Scenario: Fixing a bug

**Step-by-step:**

1. **Reproduce the bug**
   - [ ] Document exact steps to reproduce
   - [ ] Identify root cause
   - [ ] Check if related to known issues

2. **Fix the bug**
   - [ ] Make minimal necessary changes
   - [ ] Add code comments explaining the fix
   - [ ] Reference issue number if applicable

3. **Add regression test**
   - [ ] Create test that would catch this bug
   - [ ] Verify test fails before fix
   - [ ] Verify test passes after fix

4. **Update documentation only if user-facing**
   - [ ] Remove outdated workarounds from README
   - [ ] Update troubleshooting section
   - [ ] Update known issues list

5. **Test thoroughly**
   - [ ] Test the specific bug is fixed
   - [ ] Test related functionality
   - [ ] Test for new bugs introduced

### Dependency Map for Bug Fixes:

```
Bug Fix
    ↓
    ├─ Implementation file ...................... [Required - Fix code]
    ├─ Code comments ............................ [Required - Explain fix]
    ├─ Tests .................................... [Recommended - Regression test]
    ├─ README troubleshooting ................... [If user-facing]
    └─ CHANGELOG ................................ [If maintained]
```

---

## Cross-Reference: File Update Requirements

### When you modify these files, also update:

| File Modified | Must Also Update |
|---------------|------------------|
| **database/schema.sql** | Nothing (this is source of truth) |
| **Any table in database** | schema.sql, migration script, database.js |
| **services/database.js** | Feature README (if new functions) |
| **server.js** (new endpoint) | API docs in README, PROJECT_PLAN |
| **server.js** (new config) | .env, .env.example, README |
| **.env** | .env.example, README config section |
| **package.json** (dependencies) | README installation section |
| **services/** (new service) | PROJECT_PLAN architecture section |
| **public/** (new directory) | Express static middleware, README |
| **Any file move** | All files that import it, README structure |

---

## Documentation Sync Verification

### Before committing, run this checklist:

```bash
# 1. Check for schema changes
git diff database/schema.sql

# 2. If schema changed, verify migration exists
ls migrate-*.js

# 3. Check for new .env variables
git diff .env

# 4. If .env changed, verify .env.example updated
git diff .env.example

# 5. Check for new files
git status | grep "new file"

# 6. If new files, verify documented in README
grep -i "new-file-name" *.md

# 7. Verify PROJECT_PLAN updated
git diff VIDEO_CRAWLER_PROJECT_PLAN.md

# 8. Final review
git diff
```

---

## Template: Pull Request Checklist

When reviewing PRs, verify:

```markdown
## Documentation Checklist

- [ ] Code changes implemented correctly
- [ ] If database changes: schema.sql updated
- [ ] If database changes: migration script created and tested
- [ ] If config changes: .env.example updated
- [ ] If API changes: README API docs updated
- [ ] If new feature: PROJECT_PLAN updated
- [ ] If file moves: all imports updated
- [ ] Appropriate README sections updated
- [ ] Code comments added for complex logic
- [ ] No sensitive data committed
- [ ] Tests pass (if applicable)
```

---

## Common Scenarios Quick Reference

### "I added a database column"
1. Update `database/schema.sql` with ALTER TABLE
2. Create `migrate-add-column.js`
3. Run migration
4. Update `services/database.js` queries
5. Update feature README

### "I added a new API endpoint"
1. Implement in `server.js`
2. Document in README API section
3. Update `VIDEO_CRAWLER_PROJECT_PLAN.md`
4. Add curl example
5. Test with Postman/curl

### "I added an environment variable"
1. Add to `.env`
2. **IMMEDIATELY** add to `.env.example` with placeholder
3. Document in README configuration section
4. Use in code with fallback default

### "I created a new service"
1. Create file in `services/`
2. Add JSDoc comments
3. Export functions
4. Document in PROJECT_PLAN architecture
5. Add usage examples in README

### "I moved a file"
1. Use `git mv` to preserve history
2. Update ALL imports
3. Update README file structure
4. Test that server still starts

### "I fixed a bug"
1. Fix the code
2. Add comment explaining fix
3. Create regression test
4. Update README if user-facing
5. Note in CHANGELOG if maintained

---

## Automation Helpers

### Script to check documentation sync:

```bash
#!/bin/bash
# Save as: scripts/check-docs-sync.sh

echo "Checking documentation sync..."

# Check if schema.sql matches database
echo "1. Checking schema.sql..."
if git diff --name-only | grep -q "services/database.js"; then
  if ! git diff --name-only | grep -q "database/schema.sql"; then
    echo "⚠️  WARNING: database.js modified but schema.sql not updated"
  fi
fi

# Check if .env.example matches .env
echo "2. Checking .env.example..."
if git diff --name-only | grep -q "^.env$"; then
  if ! git diff --name-only | grep -q ".env.example"; then
    echo "⚠️  WARNING: .env modified but .env.example not updated"
  fi
fi

# Check if README updated for new files
echo "3. Checking for new files..."
NEW_FILES=$(git diff --name-only --diff-filter=A)
if [ -n "$NEW_FILES" ]; then
  echo "   New files detected:"
  echo "$NEW_FILES"
  echo "   ℹ️  Ensure these are documented in README"
fi

echo "Documentation sync check complete!"
```

### Usage:
```bash
chmod +x scripts/check-docs-sync.sh
./scripts/check-docs-sync.sh
```

---

## Integration with Development Flow

### Git Workflow Integration:

```bash
# 1. Create feature branch
git checkout -b feature/new-feature

# 2. Make code changes
# ... edit files ...

# 3. Before committing, review checklist
cat .claude/project-checklist.md | grep -A 10 "Feature Changes"

# 4. Update documentation
# ... update READMEs, schema.sql, etc ...

# 5. Verify sync
./scripts/check-docs-sync.sh  # If you created the script above

# 6. Commit with descriptive message
git add .
git commit -m "feat: Add new feature

- Implemented X
- Updated schema.sql with new table
- Updated .env.example with config
- Documented in README"

# 7. Before pushing, final review
git diff main...HEAD --name-only
```

---

## Training New Contributors

### Onboarding Checklist:

1. Read `.claude/project-checklist.md`
2. Read this workflow guide
3. Review `VIDEO_CRAWLER_PROJECT_PLAN.md`
4. Read `CONTRIBUTING.md` (if exists)
5. Make a small test change following workflows
6. Get feedback on documentation updates

### First Contribution Exercise:

"Add a new environment variable for testing:"

1. Add `TEST_MODE=false` to `.env`
2. Add to `.env.example` with comment
3. Use in code: `const testMode = process.env.TEST_MODE === 'true'`
4. Document in README
5. Submit PR
6. Verify all documentation updated correctly

---

## Summary: The Documentation Flow

```
Code Change
    ↓
Identify Change Type (database/API/config/feature/structure/bug)
    ↓
Review .claude/project-checklist.md for that type
    ↓
Update Source of Truth First (schema.sql, .env.example, etc.)
    ↓
Implement Change
    ↓
Update Dependent Documentation (READMEs, PROJECT_PLAN)
    ↓
Test Everything
    ↓
Verify with checklist before commit
    ↓
Commit
```

---

**Key Principle**: Documentation is not an afterthought - it's part of the implementation.

**Golden Rule**: If you change code, you MUST change documentation. No exceptions.

---

**Last Updated:** 2025-11-28
**Purpose:** Prevent documentation drift by providing clear workflows
**See Also:** `.claude/project-checklist.md` for detailed checklists

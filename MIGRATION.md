# Database Migration Guide

This guide explains how to migrate data between SQLite and MySQL databases.

## Prerequisites

- Node.js installed
- MySQL server accessible (for MySQL migrations)
- All required npm packages installed (`npm install`)

## Migration Commands

### SQLite to MySQL

Migrate your data from SQLite to MySQL database.

**Quick Start:**

```bash
npm run migrate:sqlite-to-mysql
```

**Or directly:**

```bash
node migrate-sqlite-to-mysql.js
```

**Environment Variables Required:**

Create or update your `.env` file with these variables:

```env
DB_HOST=your_mysql_host
DB_PORT=3306
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=your_mysql_database
SQLITE_PATH=./data/videos.db
```

**What gets migrated:**

- ✅ `discovered_videos` table
- ✅ `crawl_jobs` table
- ✅ `video_series` table
- ✅ `video_episodes` table
- ✅ All indexes and foreign keys

**Features:**

- Automatically creates MySQL schema if it doesn't exist
- Handles duplicate entries gracefully (ON DUPLICATE KEY UPDATE)
- Progress indication for large datasets
- Detailed migration statistics

---

### MySQL to SQLite

Migrate your data from MySQL to SQLite database.

**Quick Start:**

```bash
npm run migrate:mysql-to-sqlite
```

**Or directly:**

```bash
node migrate-mysql-to-sqlite.js
```

**Note:** Update MySQL credentials directly in the script or modify it to use environment variables.

---

## Switching Database Type

To switch your application between SQLite and MySQL:

**Option 1: Using Environment Variable**

```bash
export DB_TYPE=mysql  # Use MySQL
export DB_TYPE=sqlite # Use SQLite
npm start
```

**Option 2: Update .env file**

```env
DB_TYPE=mysql  # or sqlite
```

Then restart your application:

```bash
npm start
```

---

## Migration Workflow Examples

### Example 1: Moving from SQLite to MySQL

```bash
# 1. Ensure your .env file has MySQL credentials
cat > .env << EOF
DB_TYPE=sqlite
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=video_crawler
SQLITE_PATH=./data/videos.db
EOF

# 2. Run the migration
npm run migrate:sqlite-to-mysql

# 3. Verify migration was successful
# Check the console output for statistics

# 4. Switch your app to use MySQL
# Update .env: DB_TYPE=mysql
# Then restart: npm start
```

### Example 2: Backup to SQLite

```bash
# Create a backup of your MySQL data to SQLite
DB_TYPE=mysql npm run migrate:mysql-to-sqlite

# This creates/updates ./data/videos.db with your MySQL data
```

---

## Troubleshooting

### Connection Errors

**MySQL Connection Failed:**
```
❌ Missing required environment variables: DB_HOST, DB_PASSWORD
```

**Solution:** Ensure all required environment variables are set in your `.env` file.

### Duplicate Entries

The migration scripts handle duplicates gracefully:
- `discovered_videos`: Updates existing records based on `file_url_hash`
- `video_series`: Updates existing records based on `series_slug`
- Other tables: Skips duplicates and reports count

### Large Datasets

For very large databases (100,000+ records):
- Migration may take several minutes
- Progress is displayed every 100 records
- Consider running during off-peak hours

### Foreign Key Constraints

If you encounter foreign key errors with `video_episodes`:
- Ensure `video_series` migration completes successfully first
- Check that referenced video IDs exist in `discovered_videos`

---

## Database Schema Compatibility

Both SQLite and MySQL schemas are maintained in sync. Key differences handled automatically:

| Feature | SQLite | MySQL |
|---------|--------|-------|
| Auto Increment | `INTEGER PRIMARY KEY AUTOINCREMENT` | `INT AUTO_INCREMENT PRIMARY KEY` |
| Text Fields | `TEXT` | `TEXT` or `VARCHAR` |
| Boolean | `INTEGER` (0/1) | `TINYINT(1)` |
| Timestamps | `DATETIME` | `TIMESTAMP` |
| Unique Constraints | `UNIQUE` | `UNIQUE KEY` |

---

## Best Practices

1. **Always backup before migrating:**
   ```bash
   # Backup SQLite
   cp ./data/videos.db ./data/videos.db.backup

   # Backup MySQL
   mysqldump -u user -p database_name > backup.sql
   ```

2. **Test migrations on a copy first:**
   - Use a test database
   - Verify data integrity after migration

3. **Monitor the migration:**
   - Check console output for errors
   - Review migration statistics
   - Verify record counts match

4. **Run migrations during maintenance windows:**
   - Stop the application first
   - Migrate the data
   - Switch database type
   - Restart application

---

## Performance Tips

- **For faster SQLite to MySQL migration:**
  - Temporarily disable MySQL binary logging
  - Use a local MySQL instance when possible
  - Consider increasing MySQL's `max_allowed_packet`

- **For faster MySQL to SQLite migration:**
  - Run on SSD storage
  - Close other applications using the SQLite database

---

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the console output for specific error messages
3. Ensure all environment variables are correctly set
4. Verify database connectivity independently

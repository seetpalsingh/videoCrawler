require('dotenv').config({ override: true });

module.exports = {
  type: process.env.DB_TYPE || 'sqlite',

  // MySQL Configuration
  mysql: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'video_crawler',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  },

  // SQLite Configuration
  sqlite: {
    filename: process.env.SQLITE_PATH || './data/videos.db',
  },
};

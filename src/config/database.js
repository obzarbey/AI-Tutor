const { Sequelize } = require('sequelize');

// MySQL/Sequelize configuration (legacy - for backward compatibility)
const sequelize = new Sequelize(
  process.env.DB_NAME || 'ai_tutor_admin',
  process.env.DB_USER || 'root',
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    },
    dialectOptions: {
      connectTimeout: 60000,
      acquireTimeout: 60000,
      timeout: 60000,
    }
  }
);

module.exports = sequelize;

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

// Import database connections
const mongoConnection = require('./src/admin/models/mongodb/connection');
const sequelize = require('./src/config/database');

// Import route handlers
const adminRoutes = require('./src/admin/routes/adminRoutes');
const studentRoutes = require('./src/student/routes/studentRoutes');
const adminRoutesMongo = require('./src/admin/routes/adminRoutesMongo');
const studentRoutesMongo = require('./src/admin/routes/studentRoutesMongo');

// Import middleware
const rateLimiter = require('./src/middleware/rateLimiter');
const errorHandler = require('./src/middleware/errorHandler');
const logger = require('./src/utils/logger');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Logging middleware
app.use(morgan('combined', {
  stream: { write: message => logger.info(message.trim()) }
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
app.use(rateLimiter);

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    // Check MongoDB connection
    const mongoStatus = mongoConnection.getConnectionStatus();
    
    // Check MySQL connection
    let mysqlStatus = { connected: false };
    try {
      await sequelize.authenticate();
      mysqlStatus = { connected: true, database: sequelize.config.database };
    } catch (error) {
      mysqlStatus = { connected: false, error: error.message };
    }

    res.status(200).json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      databases: {
        mongodb: mongoStatus,
        mysql: mysqlStatus
      },
      memory: process.memoryUsage(),
      version: process.env.npm_package_version || '1.0.0'
    });
  } catch (error) {
    logger.error('Health check failed', { error: error.message });
    res.status(500).json({
      status: 'ERROR',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});

// API Routes

// Original MySQL-based routes
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);

// New MongoDB-based routes
app.use('/api/admin/mongo', adminRoutesMongo);
app.use('/api/student/mongo', studentRoutesMongo);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'AI Tutor Backend API',
    version: '2.0.0',
    description: 'Dual-database AI tutoring platform with MongoDB and MySQL support',
    databases: {
      mongodb: 'Enhanced document-based storage for educational content',
      mysql: 'Relational data storage (legacy support)'
    },
    endpoints: {
      mysql_admin: '/api/admin/*',
      mysql_student: '/api/student/*',
      mongodb_admin: '/api/admin/mongo/*',
      mongodb_student: '/api/student/mongo/*',
      health: '/health'
    },
    documentation: 'See README.md for detailed API documentation'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found',
    requestedPath: req.originalUrl,
    availableEndpoints: [
      '/api/admin/*',
      '/api/student/*',
      '/api/admin/mongo/*',
      '/api/student/mongo/*',
      '/health'
    ]
  });
});

// Error handling middleware
app.use(errorHandler);

// Database connection and server startup
async function startServer() {
  try {
    logger.info('🚀 Starting AI Tutor Backend Server...');

    // Connect to MongoDB
    try {
      await mongoConnection.connect();
      logger.info('✅ MongoDB connection established');
    } catch (mongoError) {
      logger.warn('⚠️ MongoDB connection failed, continuing without MongoDB features', {
        error: mongoError.message
      });
    }

    // Connect to MySQL/Sequelize
    try {
      await sequelize.authenticate();
      logger.info('✅ MySQL connection established');
      
      // Sync database (development only)
      if (process.env.NODE_ENV === 'development') {
        await sequelize.sync({ alter: false });
        logger.info('📊 MySQL database synchronized');
      }
    } catch (mysqlError) {
      logger.warn('⚠️ MySQL connection failed, continuing without MySQL features', {
        error: mysqlError.message
      });
    }

    // Start server
    const server = app.listen(PORT, () => {
      logger.info(`🌟 AI Tutor Backend running on port ${PORT}`, {
        environment: process.env.NODE_ENV || 'development',
        port: PORT,
        pid: process.pid
      });

      logger.info('📋 Available API endpoints:', {
        mysql_admin: `http://localhost:${PORT}/api/admin`,
        mysql_student: `http://localhost:${PORT}/api/student`,
        mongodb_admin: `http://localhost:${PORT}/api/admin/mongo`,
        mongodb_student: `http://localhost:${PORT}/api/student/mongo`,
        health: `http://localhost:${PORT}/health`
      });
    });

    // Graceful shutdown handling
    const gracefulShutdown = async (signal) => {
      logger.info(`📴 ${signal} received, starting graceful shutdown...`);
      
      server.close(async () => {
        try {
          // Close database connections
          await mongoConnection.disconnect();
          await sequelize.close();
          
          logger.info('✅ Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          logger.error('❌ Error during shutdown:', { error: error.message });
          process.exit(1);
        }
      });

      // Force close after 10 seconds
      setTimeout(() => {
        logger.error('⏰ Force shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions and rejections
    process.on('uncaughtException', (error) => {
      logger.error('💥 Uncaught Exception:', { error: error.message, stack: error.stack });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('💥 Unhandled Rejection at:', { promise, reason });
      process.exit(1);
    });

  } catch (error) {
    logger.error('❌ Failed to start server:', { error: error.message });
    process.exit(1);
  }
}

// Start the server
startServer();

module.exports = app;

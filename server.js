const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const tutorController = require('./src/controllers/tutorController');
const pdfController = require('./src/controllers/pdfController');
const curriculumController = require('./src/controllers/curriculumController');
const { errorHandler, notFoundHandler } = require('./src/utils/errorHandler');
const logger = require('./src/utils/logger');
const rateLimiter = require('./src/utils/rateLimiter');

// Import new platform routes
const adminRoutes = require('./src/admin/routes/adminRoutes');
const studentRoutes = require('./src/student/routes/studentRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Security and middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
app.use('/api/', rateLimiter);

// Root route - API information
app.get('/', (req, res) => {
  res.json({
    name: 'AI Tutor Backend API',
    version: process.env.npm_package_version || '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    platforms: {
      original: {
        description: 'Original AI Tutor endpoints',
        endpoints: {
          health: '/health',
          tutor: '/api/tutor',
          pdf: '/api/pdf',
          curriculum: '/api/curriculum'
        }
      },
      admin: {
        description: 'Professional Admin Platform for content management',
        baseUrl: '/api/admin',
        features: ['PDF processing', 'Content validation', 'AI training', 'Quality control']
      },
      student: {
        description: 'Student Learning Platform for content consumption',
        baseUrl: '/api/student',
        features: ['Content discovery', 'Topic learning', 'Search', 'Learning paths']
      }
    },
    documentation: 'See README.md for API documentation'
  });
});

// Favicon handler
app.get('/favicon.ico', (req, res) => {
  res.status(204).send();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0'
  });
});

// API Routes
app.use('/api/tutor', tutorController);
app.use('/api/pdf', pdfController);
app.use('/api/curriculum', curriculumController);

// New Platform Routes
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  process.exit(0);
});

app.listen(PORT, () => {
  logger.info(`🚀 AI Tutor Backend Server running on port ${PORT}`);
  logger.info(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`📚 Health check: http://localhost:${PORT}/health`);
});

module.exports = app;

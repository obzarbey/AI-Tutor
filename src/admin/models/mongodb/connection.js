const mongoose = require('mongoose');
const logger = require('../../../utils/logger');

class MongoConnection {
  constructor() {
    this.connection = null;
    this.isConnected = false;
  }

  async connect() {
    try {
      if (this.isConnected) {
        return this.connection;
      }

      const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ai_tutor_admin';
      
      const options = {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        family: 4
      };

      this.connection = await mongoose.connect(mongoURI, options);
      this.isConnected = true;

      logger.info('✅ MongoDB connected successfully', {
        service: 'mongodb-connection',
        database: this.connection.connection.name,
        host: this.connection.connection.host,
        port: this.connection.connection.port
      });

      // Handle connection events
      mongoose.connection.on('error', (error) => {
        logger.error('MongoDB connection error:', {
          service: 'mongodb-connection',
          error: error.message
        });
      });

      mongoose.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected', {
          service: 'mongodb-connection'
        });
        this.isConnected = false;
      });

      mongoose.connection.on('reconnected', () => {
        logger.info('MongoDB reconnected', {
          service: 'mongodb-connection'
        });
        this.isConnected = true;
      });

      return this.connection;
    } catch (error) {
      logger.error('Failed to connect to MongoDB:', {
        service: 'mongodb-connection',
        error: error.message
      });
      throw error;
    }
  }

  async disconnect() {
    try {
      if (this.connection) {
        await mongoose.disconnect();
        this.isConnected = false;
        logger.info('MongoDB connection closed', {
          service: 'mongodb-connection'
        });
      }
    } catch (error) {
      logger.error('Error closing MongoDB connection:', {
        service: 'mongodb-connection',
        error: error.message
      });
      throw error;
    }
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name
    };
  }
}

module.exports = new MongoConnection();

const mongoose = require('mongoose');
const mongoConnection = require('./connection');
const logger = require('../../../utils/logger');

// Import all MongoDB models
const PDFDocument = require('./PDFDocument');
const ExtractedContent = require('./ExtractedContent');
const Topic = require('./Topic');
const ContentValidation = require('./ContentValidation');
const AIKnowledgeBase = require('./AIKnowledgeBase');

class MongoModels {
  constructor() {
    this.isInitialized = false;
    this.models = {
      PDFDocument,
      ExtractedContent,
      Topic,
      ContentValidation,
      AIKnowledgeBase
    };
  }

  async initialize() {
    try {
      if (this.isInitialized) {
        return this.models;
      }

      // Connect to MongoDB
      await mongoConnection.connect();

      // Set up model relationships and virtual populations
      this.setupVirtualPopulations();

      // Create indexes
      await this.createIndexes();

      this.isInitialized = true;
      
      logger.info('MongoDB models initialized successfully', {
        service: 'mongodb-models',
        models: Object.keys(this.models)
      });

      return this.models;
    } catch (error) {
      logger.error('Failed to initialize MongoDB models:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }

  setupVirtualPopulations() {
    // Set up virtual population options
    PDFDocument.schema.set('toJSON', { virtuals: true });
    PDFDocument.schema.set('toObject', { virtuals: true });
    
    ExtractedContent.schema.set('toJSON', { virtuals: true });
    ExtractedContent.schema.set('toObject', { virtuals: true });
    
    Topic.schema.set('toJSON', { virtuals: true });
    Topic.schema.set('toObject', { virtuals: true });
    
    ContentValidation.schema.set('toJSON', { virtuals: true });
    ContentValidation.schema.set('toObject', { virtuals: true });
    
    AIKnowledgeBase.schema.set('toJSON', { virtuals: true });
    AIKnowledgeBase.schema.set('toObject', { virtuals: true });
  }

  async createIndexes() {
    try {
      logger.info('Creating MongoDB indexes...', { service: 'mongodb-models' });

      // Create compound indexes for common queries
      await PDFDocument.collection.createIndex({ classLevel: 1, subject: 1, curriculumBoard: 1 });
      await PDFDocument.collection.createIndex({ processingStatus: 1, validationStatus: 1 });
      
      await ExtractedContent.collection.createIndex({ pdfDocumentId: 1, chapterNumber: 1 });
      
      await Topic.collection.createIndex({ extractedContentId: 1, topicNumber: 1 });
      await Topic.collection.createIndex({ classLevel: 1, subject: 1, difficultyLevel: 1 });
      
      await ContentValidation.collection.createIndex({ topicId: 1, validationStatus: 1 });
      await ContentValidation.collection.createIndex({ 'scores.overallScore': -1, validationStatus: 1 });
      
      await AIKnowledgeBase.collection.createIndex({ topicId: 1, chunkType: 1 });
      await AIKnowledgeBase.collection.createIndex({ 'metadata.classLevel': 1, 'metadata.subject': 1 });

      logger.info('MongoDB indexes created successfully', { service: 'mongodb-models' });
    } catch (error) {
      logger.warn('Some indexes might already exist or failed to create:', {
        service: 'mongodb-models',
        error: error.message
      });
    }
  }

  async dropDatabase() {
    try {
      await mongoose.connection.db.dropDatabase();
      logger.info('Database dropped successfully', { service: 'mongodb-models' });
    } catch (error) {
      logger.error('Error dropping database:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }

  async syncModels() {
    try {
      // MongoDB doesn't require explicit syncing like SQL databases
      // But we can perform any necessary setup here
      logger.info('MongoDB models synced', { service: 'mongodb-models' });
      return true;
    } catch (error) {
      logger.error('Error syncing models:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }

  async getStats() {
    try {
      const stats = {};
      
      for (const [modelName, Model] of Object.entries(this.models)) {
        stats[modelName] = {
          count: await Model.countDocuments(),
          indexes: await Model.collection.getIndexes()
        };
      }

      return stats;
    } catch (error) {
      logger.error('Error getting model stats:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }

  // Utility methods for data migration from MySQL
  async migrateFromMySQL(mysqlData) {
    try {
      logger.info('Starting migration from MySQL to MongoDB', {
        service: 'mongodb-models'
      });

      const migrationResult = {
        pdfDocuments: 0,
        extractedContents: 0,
        topics: 0,
        validations: 0,
        knowledgeBase: 0,
        errors: []
      };

      // Migrate PDF Documents
      if (mysqlData.pdfDocuments) {
        for (const doc of mysqlData.pdfDocuments) {
          try {
            const mongoDoc = this.convertPDFDocumentFromMySQL(doc);
            await PDFDocument.create(mongoDoc);
            migrationResult.pdfDocuments++;
          } catch (error) {
            migrationResult.errors.push(`PDFDocument ${doc.id}: ${error.message}`);
          }
        }
      }

      // Migrate other models similarly...
      // Implementation would continue for other models

      logger.info('Migration completed', {
        service: 'mongodb-models',
        result: migrationResult
      });

      return migrationResult;
    } catch (error) {
      logger.error('Migration failed:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }

  convertPDFDocumentFromMySQL(mysqlDoc) {
    return {
      filename: mysqlDoc.filename,
      originalName: mysqlDoc.original_name,
      filePath: mysqlDoc.file_path,
      fileSize: mysqlDoc.file_size,
      classLevel: mysqlDoc.class_level,
      subject: mysqlDoc.subject,
      curriculumBoard: mysqlDoc.curriculum_board,
      processingStatus: mysqlDoc.processing_status,
      aiConfidenceScore: mysqlDoc.ai_confidence_score,
      validationStatus: mysqlDoc.validation_status,
      qualityScore: mysqlDoc.quality_score,
      chaptersExtracted: mysqlDoc.chapters_extracted,
      topicsGenerated: mysqlDoc.topics_generated,
      processingLog: mysqlDoc.processing_log || [],
      uploadedBy: mysqlDoc.uploaded_by || 'system',
      processedAt: mysqlDoc.processed_at,
      lastValidatedAt: mysqlDoc.last_validated_at,
      createdAt: mysqlDoc.created_at,
      updatedAt: mysqlDoc.updated_at
    };
  }

  // Health check method
  async healthCheck() {
    try {
      const connectionStatus = mongoConnection.getConnectionStatus();
      const stats = await this.getStats();
      
      return {
        status: 'healthy',
        connection: connectionStatus,
        models: Object.keys(this.models),
        collections: stats,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async close() {
    try {
      await mongoConnection.disconnect();
      this.isInitialized = false;
      logger.info('MongoDB connection closed', { service: 'mongodb-models' });
    } catch (error) {
      logger.error('Error closing MongoDB connection:', {
        service: 'mongodb-models',
        error: error.message
      });
      throw error;
    }
  }
}

// Export singleton instance
const mongoModels = new MongoModels();

// Also export individual models for direct access
module.exports = {
  mongoModels,
  models: mongoModels.models,
  PDFDocument,
  ExtractedContent,
  Topic,
  ContentValidation,
  AIKnowledgeBase,
  connection: mongoConnection
};

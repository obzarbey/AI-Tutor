const mongoose = require('mongoose');
const sequelize = require('../config/database');
const mongoConnection = require('../admin/models/mongodb/connection');
const { models: mongoModels } = require('../admin/models/mongodb');

// Import MySQL models
const PDFDocument = require('../admin/models/PDFDocument');
const ExtractedContent = require('../admin/models/ExtractedContent');
const Topic = require('../admin/models/Topic');
const ContentValidation = require('../admin/models/ContentValidation');
const AIKnowledgeBase = require('../admin/models/AIKnowledgeBase');

const logger = require('../utils/logger');

class DatabaseMigrationUtility {
  constructor() {
    this.migrationStats = {
      pdfDocuments: { migrated: 0, failed: 0 },
      extractedContent: { migrated: 0, failed: 0 },
      topics: { migrated: 0, failed: 0 },
      contentValidations: { migrated: 0, failed: 0 },
      aiKnowledgeBase: { migrated: 0, failed: 0 }
    };
  }

  /**
   * Complete migration from MySQL to MongoDB
   */
  async migrateAll(options = {}) {
    try {
      const { dryRun = false, batchSize = 100 } = options;
      
      logger.info('🔄 Starting complete database migration from MySQL to MongoDB', {
        service: 'migration-utility',
        dryRun,
        batchSize
      });

      // Connect to both databases
      await this.connectDatabases();

      if (dryRun) {
        logger.info('📊 DRY RUN MODE: No data will be actually migrated');
        await this.validateMigration();
        return this.migrationStats;
      }

      // Migrate in order (respecting dependencies)
      await this.migratePDFDocuments(batchSize);
      await this.migrateExtractedContent(batchSize);
      await this.migrateTopics(batchSize);
      await this.migrateContentValidations(batchSize);
      await this.migrateAIKnowledgeBase(batchSize);

      // Verify migration integrity
      await this.verifyMigration();

      logger.info('✅ Database migration completed successfully', {
        service: 'migration-utility',
        stats: this.migrationStats
      });

      return this.migrationStats;
    } catch (error) {
      logger.error('❌ Database migration failed', {
        service: 'migration-utility',
        error: error.message,
        stats: this.migrationStats
      });
      throw error;
    }
  }

  /**
   * Connect to both databases
   */
  async connectDatabases() {
    try {
      // Connect to MongoDB
      await mongoConnection.connect();
      logger.info('✅ MongoDB connected for migration');

      // Connect to MySQL
      await sequelize.authenticate();
      logger.info('✅ MySQL connected for migration');
    } catch (error) {
      logger.error('Failed to connect to databases', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Migrate PDF Documents
   */
  async migratePDFDocuments(batchSize) {
    try {
      logger.info('📄 Migrating PDF Documents...');
      
      const totalCount = await PDFDocument.count();
      logger.info(`Found ${totalCount} PDF documents to migrate`);

      let offset = 0;
      const idMapping = new Map(); // Store old ID -> new ID mapping

      while (offset < totalCount) {
        const mysqlDocs = await PDFDocument.findAll({
          limit: batchSize,
          offset: offset,
          raw: true
        });

        for (const mysqlDoc of mysqlDocs) {
          try {
            // Transform MySQL data to MongoDB format
            const mongoDoc = {
              filename: mysqlDoc.filename,
              originalName: mysqlDoc.original_name,
              filePath: mysqlDoc.file_path,
              fileSize: mysqlDoc.file_size,
              classLevel: mysqlDoc.class_level,
              subject: mysqlDoc.subject,
              curriculumBoard: mysqlDoc.curriculum_board || 'NCERT',
              processingStatus: mysqlDoc.processing_status,
              aiConfidenceScore: mysqlDoc.ai_confidence_score,
              chaptersExtracted: mysqlDoc.chapters_extracted || 0,
              topicsGenerated: mysqlDoc.topics_generated || 0,
              processedAt: mysqlDoc.processed_at,
              extractionMetadata: mysqlDoc.extraction_metadata ? JSON.parse(mysqlDoc.extraction_metadata) : {},
              processingLog: [{
                timestamp: mysqlDoc.created_at,
                action: 'migrated_from_mysql',
                message: 'Document migrated from MySQL database'
              }],
              createdAt: mysqlDoc.created_at,
              updatedAt: mysqlDoc.updated_at
            };

            const newDoc = await mongoModels.PDFDocument.create(mongoDoc);
            idMapping.set(mysqlDoc.id, newDoc._id);
            
            this.migrationStats.pdfDocuments.migrated++;
          } catch (error) {
            logger.error(`Failed to migrate PDF document ${mysqlDoc.id}`, {
              service: 'migration-utility',
              error: error.message,
              docId: mysqlDoc.id
            });
            this.migrationStats.pdfDocuments.failed++;
          }
        }

        offset += batchSize;
        logger.info(`Migrated ${Math.min(offset, totalCount)}/${totalCount} PDF documents`);
      }

      // Store mapping for next migrations
      this.pdfDocumentIdMapping = idMapping;
      logger.info(`✅ PDF Documents migration completed: ${this.migrationStats.pdfDocuments.migrated} migrated, ${this.migrationStats.pdfDocuments.failed} failed`);
    } catch (error) {
      logger.error('Error migrating PDF documents', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Migrate Extracted Content
   */
  async migrateExtractedContent(batchSize) {
    try {
      logger.info('📝 Migrating Extracted Content...');
      
      const totalCount = await ExtractedContent.count();
      logger.info(`Found ${totalCount} extracted content records to migrate`);

      let offset = 0;
      const idMapping = new Map();

      while (offset < totalCount) {
        const mysqlContent = await ExtractedContent.findAll({
          limit: batchSize,
          offset: offset,
          raw: true
        });

        for (const mysqlItem of mysqlContent) {
          try {
            const mongoDoc = {
              pdfDocumentId: this.pdfDocumentIdMapping.get(mysqlItem.pdf_document_id),
              chapterNumber: mysqlItem.chapter_number,
              chapterTitle: mysqlItem.chapter_title,
              pageStart: mysqlItem.page_start,
              pageEnd: mysqlItem.page_end,
              contentType: mysqlItem.content_type,
              contentOrder: mysqlItem.content_order || 1,
              rawContent: mysqlItem.raw_content,
              processedContent: mysqlItem.processed_content,
              learningObjectives: mysqlItem.learning_objectives ? JSON.parse(mysqlItem.learning_objectives) : [],
              difficultyLevel: mysqlItem.difficulty_level,
              estimatedTimeMinutes: mysqlItem.estimated_time_minutes,
              confidenceScore: mysqlItem.confidence_score,
              extractionMetadata: mysqlItem.extraction_metadata ? JSON.parse(mysqlItem.extraction_metadata) : {},
              qualityFlags: {
                hasImages: false,
                hasFormulas: false,
                readabilityScore: mysqlItem.confidence_score || 0.5
              },
              createdAt: mysqlItem.created_at,
              updatedAt: mysqlItem.updated_at
            };

            if (mongoDoc.pdfDocumentId) {
              const newContent = await mongoModels.ExtractedContent.create(mongoDoc);
              idMapping.set(mysqlItem.id, newContent._id);
              this.migrationStats.extractedContent.migrated++;
            } else {
              logger.warn(`Skipping extracted content ${mysqlItem.id} - no matching PDF document`);
              this.migrationStats.extractedContent.failed++;
            }
          } catch (error) {
            logger.error(`Failed to migrate extracted content ${mysqlItem.id}`, {
              service: 'migration-utility',
              error: error.message
            });
            this.migrationStats.extractedContent.failed++;
          }
        }

        offset += batchSize;
        logger.info(`Migrated ${Math.min(offset, totalCount)}/${totalCount} extracted content records`);
      }

      this.extractedContentIdMapping = idMapping;
      logger.info(`✅ Extracted Content migration completed: ${this.migrationStats.extractedContent.migrated} migrated, ${this.migrationStats.extractedContent.failed} failed`);
    } catch (error) {
      logger.error('Error migrating extracted content', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Migrate Topics
   */
  async migrateTopics(batchSize) {
    try {
      logger.info('📚 Migrating Topics...');
      
      const totalCount = await Topic.count();
      logger.info(`Found ${totalCount} topics to migrate`);

      let offset = 0;
      const idMapping = new Map();

      while (offset < totalCount) {
        const mysqlTopics = await Topic.findAll({
          limit: batchSize,
          offset: offset,
          raw: true
        });

        for (const mysqlTopic of mysqlTopics) {
          try {
            const mongoDoc = {
              extractedContentId: this.extractedContentIdMapping.get(mysqlTopic.extracted_content_id),
              classLevel: mysqlTopic.class_level,
              subject: mysqlTopic.subject,
              chapterNumber: mysqlTopic.chapter_number,
              chapterTitle: mysqlTopic.chapter_title,
              topicNumber: mysqlTopic.topic_number,
              topicTitle: mysqlTopic.topic_title,
              topicContent: mysqlTopic.topic_content,
              learningObjectives: mysqlTopic.learning_objectives ? JSON.parse(mysqlTopic.learning_objectives) : [],
              keyConcepts: mysqlTopic.key_concepts ? JSON.parse(mysqlTopic.key_concepts) : [],
              examples: mysqlTopic.examples ? JSON.parse(mysqlTopic.examples) : [],
              practiceQuestions: mysqlTopic.practice_questions ? JSON.parse(mysqlTopic.practice_questions) : [],
              difficultyLevel: mysqlTopic.difficulty_level,
              estimatedTimeMinutes: mysqlTopic.estimated_time_minutes,
              pageReferences: mysqlTopic.page_references,
              prerequisites: mysqlTopic.prerequisites ? JSON.parse(mysqlTopic.prerequisites) : [],
              teachingNotes: mysqlTopic.teaching_notes,
              commonMistakes: mysqlTopic.common_mistakes ? JSON.parse(mysqlTopic.common_mistakes) : [],
              aiGeneration: mysqlTopic.ai_generation ? JSON.parse(mysqlTopic.ai_generation) : {
                generatedBy: 'unknown',
                generatedAt: mysqlTopic.created_at,
                confidence: 0.8
              },
              createdAt: mysqlTopic.created_at,
              updatedAt: mysqlTopic.updated_at
            };

            if (mongoDoc.extractedContentId) {
              const newTopic = await mongoModels.Topic.create(mongoDoc);
              idMapping.set(mysqlTopic.id, newTopic._id);
              this.migrationStats.topics.migrated++;
            } else {
              logger.warn(`Skipping topic ${mysqlTopic.id} - no matching extracted content`);
              this.migrationStats.topics.failed++;
            }
          } catch (error) {
            logger.error(`Failed to migrate topic ${mysqlTopic.id}`, {
              service: 'migration-utility',
              error: error.message
            });
            this.migrationStats.topics.failed++;
          }
        }

        offset += batchSize;
        logger.info(`Migrated ${Math.min(offset, totalCount)}/${totalCount} topics`);
      }

      this.topicIdMapping = idMapping;
      logger.info(`✅ Topics migration completed: ${this.migrationStats.topics.migrated} migrated, ${this.migrationStats.topics.failed} failed`);
    } catch (error) {
      logger.error('Error migrating topics', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Migrate Content Validations
   */
  async migrateContentValidations(batchSize) {
    try {
      logger.info('✅ Migrating Content Validations...');
      
      const totalCount = await ContentValidation.count();
      logger.info(`Found ${totalCount} validations to migrate`);

      let offset = 0;

      while (offset < totalCount) {
        const mysqlValidations = await ContentValidation.findAll({
          limit: batchSize,
          offset: offset,
          raw: true
        });

        for (const mysqlValidation of mysqlValidations) {
          try {
            const mongoDoc = {
              pdfDocumentId: mysqlValidation.pdf_document_id ? this.pdfDocumentIdMapping.get(mysqlValidation.pdf_document_id) : null,
              contentType: mysqlValidation.content_type,
              contentId: this.getContentIdForValidation(mysqlValidation),
              validationStatus: mysqlValidation.validation_status,
              overallScore: mysqlValidation.overall_score,
              detailedScores: mysqlValidation.detailed_scores ? JSON.parse(mysqlValidation.detailed_scores) : {},
              validationCriteria: mysqlValidation.validation_criteria ? JSON.parse(mysqlValidation.validation_criteria) : [],
              issues: mysqlValidation.issues ? JSON.parse(mysqlValidation.issues) : [],
              recommendations: mysqlValidation.recommendations ? JSON.parse(mysqlValidation.recommendations) : [],
              approvalStatus: mysqlValidation.approval_status || 'pending',
              validatorNotes: mysqlValidation.validator_notes,
              reviewerNotes: mysqlValidation.reviewer_notes,
              reviewedAt: mysqlValidation.reviewed_at,
              aiValidation: mysqlValidation.ai_validation ? JSON.parse(mysqlValidation.ai_validation) : {
                model: 'unknown',
                confidence: 0.8,
                validatedAt: mysqlValidation.created_at
              },
              metadata: mysqlValidation.metadata ? JSON.parse(mysqlValidation.metadata) : {},
              createdAt: mysqlValidation.created_at,
              updatedAt: mysqlValidation.updated_at
            };

            await mongoModels.ContentValidation.create(mongoDoc);
            this.migrationStats.contentValidations.migrated++;
          } catch (error) {
            logger.error(`Failed to migrate validation ${mysqlValidation.id}`, {
              service: 'migration-utility',
              error: error.message
            });
            this.migrationStats.contentValidations.failed++;
          }
        }

        offset += batchSize;
        logger.info(`Migrated ${Math.min(offset, totalCount)}/${totalCount} validations`);
      }

      logger.info(`✅ Content Validations migration completed: ${this.migrationStats.contentValidations.migrated} migrated, ${this.migrationStats.contentValidations.failed} failed`);
    } catch (error) {
      logger.error('Error migrating content validations', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Migrate AI Knowledge Base
   */
  async migrateAIKnowledgeBase(batchSize) {
    try {
      logger.info('🧠 Migrating AI Knowledge Base...');
      
      const totalCount = await AIKnowledgeBase.count();
      logger.info(`Found ${totalCount} knowledge base entries to migrate`);

      let offset = 0;

      while (offset < totalCount) {
        const mysqlKnowledge = await AIKnowledgeBase.findAll({
          limit: batchSize,
          offset: offset,
          raw: true
        });

        for (const mysqlEntry of mysqlKnowledge) {
          try {
            const mongoDoc = {
              topicId: this.topicIdMapping.get(mysqlEntry.topic_id),
              knowledgeChunk: mysqlEntry.knowledge_chunk,
              chunkType: mysqlEntry.chunk_type,
              embeddings: mysqlEntry.embeddings ? JSON.parse(mysqlEntry.embeddings) : null,
              confidenceScore: mysqlEntry.confidence_score,
              teachingContext: mysqlEntry.teaching_context,
              metadata: mysqlEntry.metadata ? JSON.parse(mysqlEntry.metadata) : {},
              aiGeneration: mysqlEntry.ai_generation ? JSON.parse(mysqlEntry.ai_generation) : {
                sourceModel: 'unknown',
                extractionMethod: 'migration',
                generatedAt: mysqlEntry.created_at
              },
              qualityMetrics: {
                accuracy: mysqlEntry.confidence_score || 0.8,
                relevance: mysqlEntry.confidence_score || 0.8,
                completeness: mysqlEntry.confidence_score || 0.8
              },
              usageStats: {
                accessCount: 0,
                lastAccessed: null,
                avgResponseTime: 0
              },
              createdAt: mysqlEntry.created_at,
              updatedAt: mysqlEntry.updated_at
            };

            if (mongoDoc.topicId) {
              await mongoModels.AIKnowledgeBase.create(mongoDoc);
              this.migrationStats.aiKnowledgeBase.migrated++;
            } else {
              logger.warn(`Skipping knowledge base entry ${mysqlEntry.id} - no matching topic`);
              this.migrationStats.aiKnowledgeBase.failed++;
            }
          } catch (error) {
            logger.error(`Failed to migrate knowledge base entry ${mysqlEntry.id}`, {
              service: 'migration-utility',
              error: error.message
            });
            this.migrationStats.aiKnowledgeBase.failed++;
          }
        }

        offset += batchSize;
        logger.info(`Migrated ${Math.min(offset, totalCount)}/${totalCount} knowledge base entries`);
      }

      logger.info(`✅ AI Knowledge Base migration completed: ${this.migrationStats.aiKnowledgeBase.migrated} migrated, ${this.migrationStats.aiKnowledgeBase.failed} failed`);
    } catch (error) {
      logger.error('Error migrating AI knowledge base', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Verify migration integrity
   */
  async verifyMigration() {
    try {
      logger.info('🔍 Verifying migration integrity...');

      const mysqlCounts = {
        pdfDocuments: await PDFDocument.count(),
        extractedContent: await ExtractedContent.count(),
        topics: await Topic.count(),
        contentValidations: await ContentValidation.count(),
        aiKnowledgeBase: await AIKnowledgeBase.count()
      };

      const mongoCounts = {
        pdfDocuments: await mongoModels.PDFDocument.countDocuments(),
        extractedContent: await mongoModels.ExtractedContent.countDocuments(),
        topics: await mongoModels.Topic.countDocuments(),
        contentValidations: await mongoModels.ContentValidation.countDocuments(),
        aiKnowledgeBase: await mongoModels.AIKnowledgeBase.countDocuments()
      };

      logger.info('📊 Migration verification results:', {
        service: 'migration-utility',
        mysql: mysqlCounts,
        mongodb: mongoCounts,
        migrationStats: this.migrationStats
      });

      // Check for data integrity
      const integrityCheck = {
        pdfDocuments: mongoCounts.pdfDocuments === this.migrationStats.pdfDocuments.migrated,
        extractedContent: mongoCounts.extractedContent === this.migrationStats.extractedContent.migrated,
        topics: mongoCounts.topics === this.migrationStats.topics.migrated,
        contentValidations: mongoCounts.contentValidations === this.migrationStats.contentValidations.migrated,
        aiKnowledgeBase: mongoCounts.aiKnowledgeBase === this.migrationStats.aiKnowledgeBase.migrated
      };

      const allVerified = Object.values(integrityCheck).every(Boolean);
      
      if (allVerified) {
        logger.info('✅ Migration integrity verification passed');
      } else {
        logger.warn('⚠️ Migration integrity verification failed', { integrityCheck });
      }

      return { mysqlCounts, mongoCounts, integrityCheck, allVerified };
    } catch (error) {
      logger.error('Error verifying migration', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Validate migration (dry run)
   */
  async validateMigration() {
    try {
      logger.info('🔍 Validating migration readiness...');

      // Check MySQL data
      const mysqlCounts = {
        pdfDocuments: await PDFDocument.count(),
        extractedContent: await ExtractedContent.count(),
        topics: await Topic.count(),
        contentValidations: await ContentValidation.count(),
        aiKnowledgeBase: await AIKnowledgeBase.count()
      };

      // Check MongoDB readiness
      const mongoStatus = mongoConnection.getConnectionStatus();

      logger.info('📊 Migration validation results:', {
        service: 'migration-utility',
        mysqlData: mysqlCounts,
        mongodbStatus: mongoStatus,
        estimatedMigrationTime: this.estimateMigrationTime(mysqlCounts)
      });

      return { mysqlCounts, mongoStatus };
    } catch (error) {
      logger.error('Error validating migration', {
        service: 'migration-utility',
        error: error.message
      });
      throw error;
    }
  }

  // Helper methods
  getContentIdForValidation(validation) {
    if (validation.content_type === 'topic' && validation.topic_id) {
      return this.topicIdMapping.get(validation.topic_id);
    }
    if (validation.content_type === 'chapter' && validation.extracted_content_id) {
      return this.extractedContentIdMapping.get(validation.extracted_content_id);
    }
    return null;
  }

  estimateMigrationTime(counts) {
    const totalRecords = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const recordsPerSecond = 50; // Conservative estimate
    const estimatedSeconds = Math.ceil(totalRecords / recordsPerSecond);
    return `${Math.floor(estimatedSeconds / 60)}:${(estimatedSeconds % 60).toString().padStart(2, '0')} minutes`;
  }
}

module.exports = new DatabaseMigrationUtility();

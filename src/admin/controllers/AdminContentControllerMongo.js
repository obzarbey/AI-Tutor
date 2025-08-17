const multer = require('multer');
const path = require('path');
const { models } = require('../models/mongodb');
const pdfProcessingService = require('../services/PDFProcessingServiceMongo');
const contentValidationService = require('../services/ContentValidationServiceMongo');
const logger = require('../../utils/logger');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  }
});

class AdminContentControllerMongo {
  /**
   * Upload PDF document
   */
  async uploadDocument(req, res) {
    try {
      const { classLevel, subject, curriculumBoard } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({
          success: false,
          message: 'No PDF file uploaded'
        });
      }

      if (!classLevel || !subject) {
        return res.status(400).json({
          success: false,
          message: 'Class level and subject are required'
        });
      }

      // Upload and register the document
      const document = await pdfProcessingService.uploadPDFDocument(
        file.buffer,
        file.originalname,
        { classLevel, subject, curriculumBoard }
      );

      logger.info('PDF document uploaded successfully', {
        controller: 'admin-content-mongo',
        documentId: document._id,
        filename: file.originalname
      });

      res.status(201).json({
        success: true,
        message: 'PDF uploaded successfully',
        data: {
          documentId: document._id,
          filename: document.originalName,
          status: document.processingStatus,
          classLevel: document.classLevel,
          subject: document.subject,
          uploadedAt: document.createdAt
        }
      });
    } catch (error) {
      logger.error('Error uploading PDF document', {
        controller: 'admin-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to upload PDF document',
        error: error.message
      });
    }
  }

  /**
   * Process uploaded PDF document
   */
  async processDocument(req, res) {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        return res.status(400).json({
          success: false,
          message: 'Document ID is required'
        });
      }

      // Start processing in background
      pdfProcessingService.processPDFDocument(documentId)
        .catch(error => {
          logger.error('Background PDF processing failed', {
            controller: 'admin-content-mongo',
            documentId,
            error: error.message
          });
        });

      res.status(202).json({
        success: true,
        message: 'PDF processing started',
        data: {
          documentId,
          status: 'processing',
          message: 'Document processing has been initiated. Use the status endpoint to monitor progress.'
        }
      });
    } catch (error) {
      logger.error('Error starting PDF processing', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to start PDF processing',
        error: error.message
      });
    }
  }

  /**
   * Get processing status
   */
  async getProcessingStatus(req, res) {
    try {
      const { documentId } = req.params;

      const status = await pdfProcessingService.getProcessingStatus(documentId);

      res.status(200).json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('Error getting processing status', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get processing status',
        error: error.message
      });
    }
  }

  /**
   * Get all documents with filters
   */
  async getDocuments(req, res) {
    try {
      const {
        classLevel,
        subject,
        status,
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      // Build filter
      const filter = {};
      if (classLevel) filter.classLevel = parseInt(classLevel);
      if (subject) filter.subject = subject;
      if (status) filter.processingStatus = status;

      // Build sort
      const sort = {};
      sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

      // Execute query with pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const documents = await models.PDFDocument.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate('extractedContent', 'chapterNumber chapterTitle contentType confidenceScore')
        .lean();

      const total = await models.PDFDocument.countDocuments(filter);

      // Add summary stats for each document
      const documentsWithStats = await Promise.all(
        documents.map(async (doc) => {
          const topicsCount = await models.Topic.countDocuments({
            extractedContentId: { $in: doc.extractedContent?.map(c => c._id) || [] }
          });

          const validations = await models.ContentValidation.find({
            $or: [
              { pdfDocumentId: doc._id },
              { contentId: { $in: doc.extractedContent?.map(c => c._id) || [] } }
            ]
          });

          return {
            ...doc,
            stats: {
              chaptersExtracted: doc.extractedContent?.length || 0,
              topicsGenerated: topicsCount,
              validationsCompleted: validations.length,
              averageValidationScore: validations.length > 0 ? 
                Math.round(validations.reduce((sum, v) => sum + v.overallScore, 0) / validations.length) : null
            }
          };
        })
      );

      res.status(200).json({
        success: true,
        data: {
          documents: documentsWithStats,
          pagination: {
            current: parseInt(page),
            total: Math.ceil(total / parseInt(limit)),
            count: documents.length,
            totalRecords: total
          }
        }
      });
    } catch (error) {
      logger.error('Error getting documents', {
        controller: 'admin-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve documents',
        error: error.message
      });
    }
  }

  /**
   * Get document details with content
   */
  async getDocumentDetails(req, res) {
    try {
      const { documentId } = req.params;

      const document = await models.PDFDocument.findById(documentId)
        .populate({
          path: 'extractedContent',
          populate: {
            path: 'topics',
            select: 'topicNumber topicTitle difficultyLevel estimatedTimeMinutes'
          }
        })
        .lean();

      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Document not found'
        });
      }

      // Get validation summary
      const validationSummary = await contentValidationService.getValidationSummary(documentId);

      // Get knowledge base stats
      const knowledgeStats = await this.getKnowledgeBaseStats(documentId);

      res.status(200).json({
        success: true,
        data: {
          document,
          validation: validationSummary,
          knowledgeBase: knowledgeStats
        }
      });
    } catch (error) {
      logger.error('Error getting document details', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get document details',
        error: error.message
      });
    }
  }

  /**
   * Validate document content
   */
  async validateContent(req, res) {
    try {
      const { documentId } = req.params;

      // Start validation process
      const validation = await contentValidationService.validateDocumentContent(documentId);

      res.status(200).json({
        success: true,
        message: 'Content validation completed',
        data: validation
      });
    } catch (error) {
      logger.error('Error validating content', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to validate content',
        error: error.message
      });
    }
  }

  /**
   * Get validation results
   */
  async getValidationResults(req, res) {
    try {
      const { documentId } = req.params;

      const validationSummary = await contentValidationService.getValidationSummary(documentId);

      res.status(200).json({
        success: true,
        data: validationSummary
      });
    } catch (error) {
      logger.error('Error getting validation results', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get validation results',
        error: error.message
      });
    }
  }

  /**
   * Update validation status
   */
  async updateValidationStatus(req, res) {
    try {
      const { validationId } = req.params;
      const { status, reviewerNotes } = req.body;

      if (!status) {
        return res.status(400).json({
          success: false,
          message: 'Validation status is required'
        });
      }

      const validation = await contentValidationService.updateValidationStatus(
        validationId,
        status,
        reviewerNotes
      );

      res.status(200).json({
        success: true,
        message: 'Validation status updated',
        data: validation
      });
    } catch (error) {
      logger.error('Error updating validation status', {
        controller: 'admin-content-mongo',
        validationId: req.params.validationId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to update validation status',
        error: error.message
      });
    }
  }

  /**
   * Get extracted content for a document
   */
  async getExtractedContent(req, res) {
    try {
      const { documentId } = req.params;
      const { chapterNumber, contentType } = req.query;

      const filter = { pdfDocumentId: documentId };
      if (chapterNumber) filter.chapterNumber = parseInt(chapterNumber);
      if (contentType) filter.contentType = contentType;

      const content = await models.ExtractedContent.find(filter)
        .populate('topics', 'topicNumber topicTitle difficultyLevel estimatedTimeMinutes')
        .sort({ chapterNumber: 1, contentOrder: 1 });

      res.status(200).json({
        success: true,
        data: {
          extractedContent: content,
          totalChapters: await models.ExtractedContent.distinct('chapterNumber', { pdfDocumentId: documentId }).then(nums => nums.length),
          totalContent: content.length
        }
      });
    } catch (error) {
      logger.error('Error getting extracted content', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get extracted content',
        error: error.message
      });
    }
  }

  /**
   * Get topics for a document
   */
  async getTopics(req, res) {
    try {
      const { documentId } = req.params;
      const { 
        chapterNumber, 
        difficultyLevel, 
        page = 1, 
        limit = 20 
      } = req.query;

      // Get extracted content IDs for this document
      const extractedContentFilter = { pdfDocumentId: documentId };
      if (chapterNumber) extractedContentFilter.chapterNumber = parseInt(chapterNumber);

      const extractedContent = await models.ExtractedContent.find(extractedContentFilter);
      const contentIds = extractedContent.map(c => c._id);

      // Build topic filter
      const topicFilter = { extractedContentId: { $in: contentIds } };
      if (difficultyLevel) topicFilter.difficultyLevel = difficultyLevel;

      // Execute query with pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const topics = await models.Topic.find(topicFilter)
        .populate('extractedContentId', 'chapterNumber chapterTitle')
        .sort({ chapterNumber: 1, topicNumber: 1 })
        .skip(skip)
        .limit(parseInt(limit));

      const total = await models.Topic.countDocuments(topicFilter);

      res.status(200).json({
        success: true,
        data: {
          topics,
          pagination: {
            current: parseInt(page),
            total: Math.ceil(total / parseInt(limit)),
            count: topics.length,
            totalRecords: total
          }
        }
      });
    } catch (error) {
      logger.error('Error getting topics', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get topics',
        error: error.message
      });
    }
  }

  /**
   * Delete document and associated content
   */
  async deleteDocument(req, res) {
    try {
      const { documentId } = req.params;

      const document = await models.PDFDocument.findById(documentId);
      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Document not found'
        });
      }

      // Get all associated content
      const extractedContent = await models.ExtractedContent.find({ pdfDocumentId: documentId });
      const contentIds = extractedContent.map(c => c._id);
      
      const topics = await models.Topic.find({ extractedContentId: { $in: contentIds } });
      const topicIds = topics.map(t => t._id);

      // Delete in order: knowledge base -> topics -> content -> validations -> document
      await models.AIKnowledgeBase.deleteMany({ topicId: { $in: topicIds } });
      await models.Topic.deleteMany({ extractedContentId: { $in: contentIds } });
      await models.ExtractedContent.deleteMany({ pdfDocumentId: documentId });
      await models.ContentValidation.deleteMany({
        $or: [
          { pdfDocumentId: documentId },
          { contentId: { $in: [...contentIds, ...topicIds] } }
        ]
      });
      await models.PDFDocument.findByIdAndDelete(documentId);

      // Delete physical file
      try {
        const fs = require('fs').promises;
        await fs.unlink(document.filePath);
      } catch (fileError) {
        logger.warn('Failed to delete physical file', {
          controller: 'admin-content-mongo',
          filePath: document.filePath,
          error: fileError.message
        });
      }

      logger.info('Document and associated content deleted', {
        controller: 'admin-content-mongo',
        documentId,
        deletedTopics: topicIds.length,
        deletedContent: contentIds.length
      });

      res.status(200).json({
        success: true,
        message: 'Document and associated content deleted successfully',
        data: {
          documentId,
          deletedTopics: topicIds.length,
          deletedContent: contentIds.length
        }
      });
    } catch (error) {
      logger.error('Error deleting document', {
        controller: 'admin-content-mongo',
        documentId: req.params.documentId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to delete document',
        error: error.message
      });
    }
  }

  /**
   * Get dashboard analytics
   */
  async getDashboardAnalytics(req, res) {
    try {
      const analytics = await this.calculateDashboardAnalytics();

      res.status(200).json({
        success: true,
        data: analytics
      });
    } catch (error) {
      logger.error('Error getting dashboard analytics', {
        controller: 'admin-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get dashboard analytics',
        error: error.message
      });
    }
  }

  // Helper methods
  async getKnowledgeBaseStats(documentId) {
    try {
      const extractedContent = await models.ExtractedContent.find({ pdfDocumentId: documentId });
      const contentIds = extractedContent.map(c => c._id);
      
      const topics = await models.Topic.find({ extractedContentId: { $in: contentIds } });
      const topicIds = topics.map(t => t._id);

      const knowledgeEntries = await models.AIKnowledgeBase.find({ topicId: { $in: topicIds } });

      return {
        totalEntries: knowledgeEntries.length,
        averageConfidence: knowledgeEntries.length > 0 ? 
          Math.round(knowledgeEntries.reduce((sum, entry) => sum + entry.confidenceScore, 0) / knowledgeEntries.length * 100) / 100 : 0,
        chunkTypes: knowledgeEntries.reduce((acc, entry) => {
          acc[entry.chunkType] = (acc[entry.chunkType] || 0) + 1;
          return acc;
        }, {}),
        vectorsGenerated: knowledgeEntries.filter(entry => entry.embeddings?.vector).length
      };
    } catch (error) {
      logger.error('Error getting knowledge base stats', {
        controller: 'admin-content-mongo',
        error: error.message
      });
      return {
        totalEntries: 0,
        averageConfidence: 0,
        chunkTypes: {},
        vectorsGenerated: 0
      };
    }
  }

  async calculateDashboardAnalytics() {
    try {
      // Document statistics
      const totalDocuments = await models.PDFDocument.countDocuments();
      const processingStatus = await models.PDFDocument.aggregate([
        { $group: { _id: '$processingStatus', count: { $sum: 1 } } }
      ]);

      // Subject and class distribution
      const subjectDistribution = await models.PDFDocument.aggregate([
        { $group: { _id: '$subject', count: { $sum: 1 } } }
      ]);

      const classDistribution = await models.PDFDocument.aggregate([
        { $group: { _id: '$classLevel', count: { $sum: 1 } } }
      ]);

      // Content statistics
      const totalContent = await models.ExtractedContent.countDocuments();
      const totalTopics = await models.Topic.countDocuments();
      const totalValidations = await models.ContentValidation.countDocuments();

      // Quality metrics
      const validationScores = await models.ContentValidation.aggregate([
        { $group: { 
          _id: null, 
          avgScore: { $avg: '$overallScore' },
          minScore: { $min: '$overallScore' },
          maxScore: { $max: '$overallScore' }
        }}
      ]);

      // Recent activity (last 7 days)
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const recentDocuments = await models.PDFDocument.countDocuments({ 
        createdAt: { $gte: weekAgo } 
      });

      const recentValidations = await models.ContentValidation.countDocuments({ 
        createdAt: { $gte: weekAgo } 
      });

      return {
        overview: {
          totalDocuments,
          totalContent,
          totalTopics,
          totalValidations,
          recentActivity: {
            newDocuments: recentDocuments,
            newValidations: recentValidations
          }
        },
        processing: {
          statusDistribution: processingStatus.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
          }, {}),
          completionRate: totalDocuments > 0 ? 
            Math.round((processingStatus.find(s => s._id === 'completed')?.count || 0) / totalDocuments * 100) : 0
        },
        content: {
          subjectDistribution: subjectDistribution.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
          }, {}),
          classDistribution: classDistribution.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
          }, {})
        },
        quality: {
          averageScore: validationScores[0]?.avgScore || 0,
          scoreRange: {
            min: validationScores[0]?.minScore || 0,
            max: validationScores[0]?.maxScore || 0
          },
          validationCoverage: totalTopics > 0 ? 
            Math.round(totalValidations / totalTopics * 100) : 0
        }
      };
    } catch (error) {
      logger.error('Error calculating dashboard analytics', {
        controller: 'admin-content-mongo',
        error: error.message
      });
      throw error;
    }
  }
}

// Create controller instance and export route handlers
const controller = new AdminContentControllerMongo();

module.exports = {
  // File upload middleware
  uploadMiddleware: upload.single('pdf'),
  
  // Route handlers
  uploadDocument: controller.uploadDocument.bind(controller),
  processDocument: controller.processDocument.bind(controller),
  getProcessingStatus: controller.getProcessingStatus.bind(controller),
  getDocuments: controller.getDocuments.bind(controller),
  getDocumentDetails: controller.getDocumentDetails.bind(controller),
  validateContent: controller.validateContent.bind(controller),
  getValidationResults: controller.getValidationResults.bind(controller),
  updateValidationStatus: controller.updateValidationStatus.bind(controller),
  getExtractedContent: controller.getExtractedContent.bind(controller),
  getTopics: controller.getTopics.bind(controller),
  deleteDocument: controller.deleteDocument.bind(controller),
  getDashboardAnalytics: controller.getDashboardAnalytics.bind(controller)
};

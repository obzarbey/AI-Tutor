const multer = require('multer');
const path = require('path');
const PDFProcessingService = require('../services/PDFProcessingService');
const ContentValidationService = require('../services/ContentValidationService');
const { models } = require('../models');
const logger = require('../../utils/logger');

// Configure multer for PDF uploads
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

class AdminContentController {
  /**
   * Upload PDF document
   */
  async uploadPDF(req, res) {
    try {
      const { classLevel, subject, curriculumBoard } = req.body;
      
      if (!req.file) {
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

      const metadata = {
        classLevel: parseInt(classLevel),
        subject: subject.trim(),
        curriculumBoard: curriculumBoard?.trim() || 'NCERT'
      };

      const document = await PDFProcessingService.uploadPDFDocument(
        req.file.buffer,
        req.file.originalname,
        metadata
      );

      logger.info('PDF uploaded successfully', {
        controller: 'admin-content',
        action: 'upload_pdf',
        documentId: document.id,
        filename: req.file.originalname
      });

      res.status(201).json({
        success: true,
        message: 'PDF uploaded successfully',
        data: {
          documentId: document.id,
          filename: document.original_name,
          status: document.processing_status,
          metadata: {
            classLevel: document.class_level,
            subject: document.subject,
            curriculumBoard: document.curriculum_board
          }
        }
      });
    } catch (error) {
      logger.error('Error uploading PDF', {
        controller: 'admin-content',
        action: 'upload_pdf',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to upload PDF',
        error: error.message
      });
    }
  }

  /**
   * Process uploaded PDF document
   */
  async processPDF(req, res) {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        return res.status(400).json({
          success: false,
          message: 'Document ID is required'
        });
      }

      // Start processing asynchronously
      PDFProcessingService.processPDFDocument(parseInt(documentId))
        .then(async (document) => {
          logger.info('PDF processing completed', {
            controller: 'admin-content',
            action: 'process_pdf',
            documentId: document.id
          });

          // Auto-validate content after processing
          try {
            await ContentValidationService.validateDocumentContent(document.id);
          } catch (validationError) {
            logger.error('Error in auto-validation after processing', {
              controller: 'admin-content',
              documentId: document.id,
              error: validationError.message
            });
          }
        })
        .catch((error) => {
          logger.error('PDF processing failed', {
            controller: 'admin-content',
            action: 'process_pdf',
            documentId,
            error: error.message
          });
        });

      res.status(202).json({
        success: true,
        message: 'PDF processing started',
        data: {
          documentId: parseInt(documentId),
          status: 'processing',
          message: 'Document is being processed. Check status using the status endpoint.'
        }
      });
    } catch (error) {
      logger.error('Error starting PDF processing', {
        controller: 'admin-content',
        action: 'process_pdf',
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

      const status = await PDFProcessingService.getProcessingStatus(parseInt(documentId));

      res.status(200).json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('Error getting processing status', {
        controller: 'admin-content',
        action: 'get_processing_status',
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
   * List all uploaded documents
   */
  async listDocuments(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        status, 
        classLevel, 
        subject 
      } = req.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const whereClause = {};

      if (status) whereClause.processing_status = status;
      if (classLevel) whereClause.class_level = parseInt(classLevel);
      if (subject) whereClause.subject = subject;

      const { count, rows: documents } = await models.PDFDocument.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: offset,
        order: [['created_at', 'DESC']],
        include: [
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            attributes: ['id', 'chapter_number', 'chapter_title'],
            include: [{
              model: models.Topic,
              as: 'topics',
              attributes: ['id', 'topic_title']
            }]
          }
        ]
      });

      const totalPages = Math.ceil(count / parseInt(limit));

      res.status(200).json({
        success: true,
        data: {
          documents: documents.map(doc => ({
            id: doc.id,
            filename: doc.original_name,
            classLevel: doc.class_level,
            subject: doc.subject,
            curriculumBoard: doc.curriculum_board,
            status: doc.processing_status,
            confidenceScore: doc.ai_confidence_score,
            chaptersExtracted: doc.chapters_extracted,
            topicsGenerated: doc.topics_generated,
            validationStatus: doc.validation_status,
            qualityScore: doc.quality_score,
            uploadedAt: doc.created_at,
            processedAt: doc.processed_at
          })),
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalDocuments: count,
            hasNextPage: parseInt(page) < totalPages,
            hasPrevPage: parseInt(page) > 1
          }
        }
      });
    } catch (error) {
      logger.error('Error listing documents', {
        controller: 'admin-content',
        action: 'list_documents',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to list documents',
        error: error.message
      });
    }
  }

  /**
   * Get document details
   */
  async getDocumentDetails(req, res) {
    try {
      const { documentId } = req.params;

      const document = await models.PDFDocument.findByPk(parseInt(documentId), {
        include: [
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            include: [{
              model: models.Topic,
              as: 'topics',
              include: [{
                model: models.ContentValidation,
                as: 'validations',
                order: [['created_at', 'DESC']],
                limit: 1
              }]
            }]
          }
        ]
      });

      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Document not found'
        });
      }

      const details = {
        id: document.id,
        filename: document.original_name,
        fileSize: document.file_size,
        classLevel: document.class_level,
        subject: document.subject,
        curriculumBoard: document.curriculum_board,
        processingStatus: document.processing_status,
        confidenceScore: document.ai_confidence_score,
        validationStatus: document.validation_status,
        qualityScore: document.quality_score,
        uploadedAt: document.created_at,
        processedAt: document.processed_at,
        processingLog: document.processing_log,
        chapters: document.extractedContent.map(content => ({
          id: content.id,
          chapterNumber: content.chapter_number,
          chapterTitle: content.chapter_title,
          pageRange: `${content.page_start}-${content.page_end}`,
          difficultyLevel: content.difficulty_level,
          estimatedTime: content.estimated_time_minutes,
          topics: content.topics.map(topic => ({
            id: topic.id,
            topicNumber: topic.topic_number,
            topicTitle: topic.topic_title,
            difficultyLevel: topic.difficulty_level,
            estimatedTime: topic.estimated_time_minutes,
            validation: topic.validations[0] ? {
              status: topic.validations[0].validation_status,
              overallScore: topic.validations[0].overall_score,
              scores: {
                accuracy: topic.validations[0].accuracy_score,
                pedagogical: topic.validations[0].pedagogical_score,
                ageAppropriate: topic.validations[0].age_appropriateness_score,
                language: topic.validations[0].language_score,
                completeness: topic.validations[0].completeness_score
              }
            } : null
          }))
        }))
      };

      res.status(200).json({
        success: true,
        data: details
      });
    } catch (error) {
      logger.error('Error getting document details', {
        controller: 'admin-content',
        action: 'get_document_details',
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

      const validation = await ContentValidationService.validateDocumentContent(parseInt(documentId));

      res.status(200).json({
        success: true,
        message: 'Content validation completed',
        data: validation
      });
    } catch (error) {
      logger.error('Error validating content', {
        controller: 'admin-content',
        action: 'validate_content',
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
   * Get validation report
   */
  async getValidationReport(req, res) {
    try {
      const { documentId } = req.params;

      const report = await ContentValidationService.getValidationReport(parseInt(documentId));

      res.status(200).json({
        success: true,
        data: report
      });
    } catch (error) {
      logger.error('Error getting validation report', {
        controller: 'admin-content',
        action: 'get_validation_report',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get validation report',
        error: error.message
      });
    }
  }

  /**
   * Approve topic content
   */
  async approveTopic(req, res) {
    try {
      const { validationId } = req.params;
      const { reviewerNotes } = req.body;

      const validation = await ContentValidationService.approveContent(
        parseInt(validationId),
        reviewerNotes
      );

      res.status(200).json({
        success: true,
        message: 'Topic approved successfully',
        data: {
          validationId: validation.id,
          status: validation.validation_status,
          approvedAt: validation.approved_at
        }
      });
    } catch (error) {
      logger.error('Error approving topic', {
        controller: 'admin-content',
        action: 'approve_topic',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to approve topic',
        error: error.message
      });
    }
  }

  /**
   * Reject topic content
   */
  async rejectTopic(req, res) {
    try {
      const { validationId } = req.params;
      const { rejectionReason } = req.body;

      if (!rejectionReason) {
        return res.status(400).json({
          success: false,
          message: 'Rejection reason is required'
        });
      }

      const validation = await ContentValidationService.rejectContent(
        parseInt(validationId),
        rejectionReason
      );

      res.status(200).json({
        success: true,
        message: 'Topic rejected successfully',
        data: {
          validationId: validation.id,
          status: validation.validation_status,
          rejectedAt: validation.rejected_at,
          reason: rejectionReason
        }
      });
    } catch (error) {
      logger.error('Error rejecting topic', {
        controller: 'admin-content',
        action: 'reject_topic',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to reject topic',
        error: error.message
      });
    }
  }

  /**
   * Delete document
   */
  async deleteDocument(req, res) {
    try {
      const { documentId } = req.params;

      const document = await models.PDFDocument.findByPk(parseInt(documentId));
      if (!document) {
        return res.status(404).json({
          success: false,
          message: 'Document not found'
        });
      }

      // Delete file from filesystem
      const fs = require('fs').promises;
      try {
        await fs.unlink(document.file_path);
      } catch (fileError) {
        logger.warn('Could not delete physical file', {
          controller: 'admin-content',
          filePath: document.file_path,
          error: fileError.message
        });
      }

      // Delete from database (cascading delete will handle related records)
      await document.destroy();

      logger.info('Document deleted successfully', {
        controller: 'admin-content',
        action: 'delete_document',
        documentId: document.id
      });

      res.status(200).json({
        success: true,
        message: 'Document deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting document', {
        controller: 'admin-content',
        action: 'delete_document',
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
   * Get admin dashboard statistics
   */
  async getDashboardStats(req, res) {
    try {
      const stats = {
        documents: {
          total: await models.PDFDocument.count(),
          uploaded: await models.PDFDocument.count({ where: { processing_status: 'uploaded' } }),
          processing: await models.PDFDocument.count({ where: { processing_status: 'processing' } }),
          completed: await models.PDFDocument.count({ where: { processing_status: 'completed' } }),
          failed: await models.PDFDocument.count({ where: { processing_status: 'failed' } })
        },
        content: {
          totalTopics: await models.Topic.count(),
          approvedTopics: await models.ContentValidation.count({ where: { validation_status: 'approved' } }),
          pendingTopics: await models.ContentValidation.count({ where: { validation_status: 'needs_review' } }),
          rejectedTopics: await models.ContentValidation.count({ where: { validation_status: 'rejected' } })
        },
        quality: {
          averageScore: await this.calculateAverageQualityScore(),
          highQualityContent: await models.ContentValidation.count({ 
            where: { overall_score: { [models.Sequelize.Op.gte]: 85 } }
          })
        }
      };

      // Calculate processing success rate
      const totalProcessed = stats.documents.completed + stats.documents.failed;
      stats.documents.successRate = totalProcessed > 0 ? 
        Math.round((stats.documents.completed / totalProcessed) * 100) : 0;

      // Calculate approval rate
      const totalValidated = stats.content.approvedTopics + stats.content.rejectedTopics;
      stats.content.approvalRate = totalValidated > 0 ? 
        Math.round((stats.content.approvedTopics / totalValidated) * 100) : 0;

      res.status(200).json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('Error getting dashboard stats', {
        controller: 'admin-content',
        action: 'get_dashboard_stats',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get dashboard statistics',
        error: error.message
      });
    }
  }

  /**
   * Calculate average quality score
   */
  async calculateAverageQualityScore() {
    try {
      const result = await models.ContentValidation.findOne({
        attributes: [
          [models.Sequelize.fn('AVG', models.Sequelize.col('overall_score')), 'averageScore']
        ]
      });

      return result ? Math.round(result.dataValues.averageScore || 0) : 0;
    } catch (error) {
      logger.error('Error calculating average quality score', {
        error: error.message
      });
      return 0;
    }
  }
}

// Export controller instance and upload middleware
module.exports = {
  adminContentController: new AdminContentController(),
  uploadMiddleware: upload.single('pdf')
};

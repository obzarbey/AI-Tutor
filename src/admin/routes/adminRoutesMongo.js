const express = require('express');
const router = express.Router();
const adminContentController = require('../controllers/AdminContentControllerMongo');

// Admin Content Management Routes (MongoDB)

/**
 * @route   POST /api/admin/mongo/documents/upload
 * @desc    Upload and register PDF document
 * @access  Admin
 */
router.post('/documents/upload', 
  adminContentController.uploadMiddleware,
  adminContentController.uploadDocument
);

/**
 * @route   POST /api/admin/mongo/documents/:documentId/process
 * @desc    Start processing uploaded PDF document
 * @access  Admin
 */
router.post('/documents/:documentId/process', 
  adminContentController.processDocument
);

/**
 * @route   GET /api/admin/mongo/documents/:documentId/status
 * @desc    Get processing status of a document
 * @access  Admin
 */
router.get('/documents/:documentId/status', 
  adminContentController.getProcessingStatus
);

/**
 * @route   GET /api/admin/mongo/documents
 * @desc    Get all documents with filters and pagination
 * @access  Admin
 * @query   classLevel, subject, status, page, limit, sortBy, sortOrder
 */
router.get('/documents', 
  adminContentController.getDocuments
);

/**
 * @route   GET /api/admin/mongo/documents/:documentId
 * @desc    Get detailed document information with content
 * @access  Admin
 */
router.get('/documents/:documentId', 
  adminContentController.getDocumentDetails
);

/**
 * @route   POST /api/admin/mongo/documents/:documentId/validate
 * @desc    Validate document content quality
 * @access  Admin
 */
router.post('/documents/:documentId/validate', 
  adminContentController.validateContent
);

/**
 * @route   GET /api/admin/mongo/documents/:documentId/validation
 * @desc    Get validation results for a document
 * @access  Admin
 */
router.get('/documents/:documentId/validation', 
  adminContentController.getValidationResults
);

/**
 * @route   PUT /api/admin/mongo/validations/:validationId/status
 * @desc    Update validation approval status
 * @access  Admin
 */
router.put('/validations/:validationId/status', 
  adminContentController.updateValidationStatus
);

/**
 * @route   GET /api/admin/mongo/documents/:documentId/content
 * @desc    Get extracted content for a document
 * @access  Admin
 * @query   chapterNumber, contentType
 */
router.get('/documents/:documentId/content', 
  adminContentController.getExtractedContent
);

/**
 * @route   GET /api/admin/mongo/documents/:documentId/topics
 * @desc    Get topics for a document
 * @access  Admin
 * @query   chapterNumber, difficultyLevel, page, limit
 */
router.get('/documents/:documentId/topics', 
  adminContentController.getTopics
);

/**
 * @route   DELETE /api/admin/mongo/documents/:documentId
 * @desc    Delete document and all associated content
 * @access  Admin
 */
router.delete('/documents/:documentId', 
  adminContentController.deleteDocument
);

/**
 * @route   GET /api/admin/mongo/analytics/dashboard
 * @desc    Get dashboard analytics and statistics
 * @access  Admin
 */
router.get('/analytics/dashboard', 
  adminContentController.getDashboardAnalytics
);

module.exports = router;

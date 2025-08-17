const express = require('express');
const router = express.Router();
const multer = require('multer');
const pdfService = require('../services/pdfService');
const vectorService = require('../services/vectorService');
const { validate, schemas } = require('../utils/validation');
const { asyncHandler } = require('../utils/errorHandler');
const logger = require('../utils/logger');
const path = require('path');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
});

// Upload and process PDF
router.post('/upload',
  upload.single('pdf'),
  validate(schemas.pdfUpload),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'PDF file is required',
      });
    }

    const { title, description, subject, level } = req.body;
    const pdfBuffer = req.file.buffer;

    try {
      // Validate PDF
      pdfService.validatePDF(pdfBuffer);

      // Process document
      const { document, chunks } = await pdfService.processDocument(
        pdfBuffer,
        title,
        description,
        subject,
        level
      );

      // Store in vector database
      const vectorIds = await vectorService.storeDocument(
        document.id,
        document.title,
        chunks
      );

      logger.info('PDF processed and stored successfully', {
        documentId: document.id,
        title,
        chunks: chunks.length,
        vectorIds: vectorIds.length,
      });

      res.json({
        success: true,
        data: {
          documentId: document.id,
          title: document.title,
          metadata: document.metadata,
          chunksCreated: chunks.length,
          vectorsStored: vectorIds.length,
        },
        message: 'PDF processed and stored successfully',
      });

    } catch (error) {
      logger.error('Error processing PDF:', error);
      
      let statusCode = 500;
      let errorMessage = 'Failed to process PDF';
      
      if (error.message.includes('Invalid PDF') || error.message.includes('too large')) {
        statusCode = 400;
        errorMessage = error.message;
      }

      res.status(statusCode).json({
        success: false,
        error: errorMessage,
        details: error.message,
      });
    }
  })
);

// Extract text from PDF (preview without storing)
router.post('/extract',
  upload.single('pdf'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'PDF file is required',
      });
    }

    const pdfBuffer = req.file.buffer;

    try {
      // Validate PDF
      pdfService.validatePDF(pdfBuffer);

      // Extract text only
      const { text, metadata } = await pdfService.extractTextFromPDF(
        pdfBuffer,
        req.file.originalname
      );

      // Extract table of contents
      const toc = await pdfService.extractTableOfContents(text);

      // Get preview (first 1000 characters)
      const preview = text.length > 1000 
        ? text.substring(0, 1000) + '...'
        : text;

      res.json({
        success: true,
        data: {
          filename: req.file.originalname,
          metadata,
          preview,
          tableOfContents: toc,
          textLength: text.length,
          wordCount: text.split(' ').length,
        },
      });

    } catch (error) {
      logger.error('Error extracting PDF text:', error);
      
      let statusCode = 500;
      let errorMessage = 'Failed to extract PDF text';
      
      if (error.message.includes('Invalid PDF') || error.message.includes('too large')) {
        statusCode = 400;
        errorMessage = error.message;
      }

      res.status(statusCode).json({
        success: false,
        error: errorMessage,
        details: error.message,
      });
    }
  })
);

// Get processing status
router.get('/status/:documentId',
  asyncHandler(async (req, res) => {
    const { documentId } = req.params;

    try {
      // In a real application, you might store processing status in a database
      // For now, we'll check if the document exists in the vector database
      const stats = await vectorService.getIndexStats();
      
      res.json({
        success: true,
        data: {
          documentId,
          status: 'completed', // This would be dynamic in a real app
          vectorDbStats: stats,
        },
      });

    } catch (error) {
      logger.error('Error checking processing status:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to check processing status',
        details: error.message,
      });
    }
  })
);

// Delete document
router.delete('/:documentId',
  asyncHandler(async (req, res) => {
    const { documentId } = req.params;

    try {
      await vectorService.deleteDocument(documentId);

      logger.info('Document deleted successfully', { documentId });

      res.json({
        success: true,
        message: 'Document deleted successfully',
        data: { documentId },
      });

    } catch (error) {
      logger.error('Error deleting document:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete document',
        details: error.message,
      });
    }
  })
);

// Get upload guidelines
router.get('/guidelines',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        fileTypes: ['PDF'],
        maxFileSize: '50MB',
        recommendations: [
          'Use high-quality PDFs with selectable text',
          'Avoid scanned PDFs when possible (OCR quality may vary)',
          'Include clear headings and structure for better chunking',
          'Educational content works best (textbooks, articles, etc.)',
        ],
        processing: {
          steps: [
            'Text extraction from PDF',
            'Content chunking for optimal retrieval',
            'Embedding generation using OpenAI',
            'Vector storage in Pinecone database',
          ],
          averageTime: '1-5 minutes depending on document size',
        },
      },
    });
  })
);

// Batch upload endpoint
router.post('/batch-upload',
  upload.array('pdfs', 10), // Allow up to 10 files
  asyncHandler(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one PDF file is required',
      });
    }

    const results = [];
    const errors = [];

    for (const file of req.files) {
      try {
        pdfService.validatePDF(file.buffer);

        const { document, chunks } = await pdfService.processDocument(
          file.buffer,
          file.originalname,
          '',
          '',
          'middle'
        );

        const vectorIds = await vectorService.storeDocument(
          document.id,
          document.title,
          chunks
        );

        results.push({
          filename: file.originalname,
          documentId: document.id,
          chunksCreated: chunks.length,
          status: 'success',
        });

      } catch (error) {
        errors.push({
          filename: file.originalname,
          error: error.message,
          status: 'failed',
        });
      }
    }

    logger.info('Batch upload completed', {
      totalFiles: req.files.length,
      successful: results.length,
      failed: errors.length,
    });

    res.json({
      success: true,
      data: {
        results,
        errors,
        summary: {
          totalFiles: req.files.length,
          successful: results.length,
          failed: errors.length,
        },
      },
    });
  })
);

module.exports = router;

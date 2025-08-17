const express = require('express');
const { adminContentController, uploadMiddleware } = require('../controllers/ContentController');

const router = express.Router();

// PDF Document Management Routes
router.post('/upload-pdf', 
  uploadMiddleware, 
  adminContentController.uploadPDF.bind(adminContentController)
);

router.post('/process-pdf/:documentId', 
  adminContentController.processPDF.bind(adminContentController)
);

router.get('/processing-status/:documentId', 
  adminContentController.getProcessingStatus.bind(adminContentController)
);

router.get('/documents', 
  adminContentController.listDocuments.bind(adminContentController)
);

router.get('/documents/:documentId', 
  adminContentController.getDocumentDetails.bind(adminContentController)
);

router.delete('/documents/:documentId', 
  adminContentController.deleteDocument.bind(adminContentController)
);

// Content Validation Routes
router.post('/validate-content/:documentId', 
  adminContentController.validateContent.bind(adminContentController)
);

router.get('/validation-report/:documentId', 
  adminContentController.getValidationReport.bind(adminContentController)
);

router.post('/approve-topic/:validationId', 
  adminContentController.approveTopic.bind(adminContentController)
);

router.post('/reject-topic/:validationId', 
  adminContentController.rejectTopic.bind(adminContentController)
);

// Dashboard and Statistics
router.get('/dashboard/stats', 
  adminContentController.getDashboardStats.bind(adminContentController)
);

module.exports = router;

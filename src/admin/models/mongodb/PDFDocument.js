const mongoose = require('mongoose');

const PDFDocumentSchema = new mongoose.Schema({
  filename: {
    type: String,
    required: true,
    maxLength: 255
  },
  originalName: {
    type: String,
    required: true,
    maxLength: 255
  },
  filePath: {
    type: String,
    required: true,
    maxLength: 500
  },
  fileSize: {
    type: Number,
    required: true,
    min: 0
  },
  classLevel: {
    type: Number,
    required: true,
    min: 1,
    max: 12
  },
  subject: {
    type: String,
    required: true,
    enum: ['Mathematics', 'Science', 'English', 'Social Studies', 'Hindi', 'Physics', 'Chemistry', 'Biology', 'History', 'Geography', 'Civics', 'Economics']
  },
  curriculumBoard: {
    type: String,
    required: true,
    enum: ['NCERT', 'CBSE', 'ICSE', 'State', 'Other'],
    default: 'NCERT'
  },
  processingStatus: {
    type: String,
    required: true,
    enum: ['uploaded', 'processing', 'extracting', 'analyzing', 'generating_topics', 'training_ai', 'completed', 'failed'],
    default: 'uploaded'
  },
  aiConfidenceScore: {
    type: Number,
    min: 0,
    max: 1,
    default: null
  },
  validationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'needs_review'],
    default: 'pending'
  },
  qualityScore: {
    type: Number,
    min: 0,
    max: 100,
    default: null
  },
  chaptersExtracted: {
    type: Number,
    min: 0,
    default: 0
  },
  topicsGenerated: {
    type: Number,
    min: 0,
    default: 0
  },
  processingLog: [{
    timestamp: {
      type: Date,
      default: Date.now
    },
    action: {
      type: String,
      required: true
    },
    message: {
      type: String,
      required: true
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  }],
  extractionMetadata: {
    totalPages: {
      type: Number,
      default: null
    },
    textLength: {
      type: Number,
      default: null
    },
    detectedLanguage: {
      type: String,
      default: null
    },
    processingDuration: {
      type: Number, // in seconds
      default: null
    }
  },
  aiProcessingDetails: {
    modelsUsed: [{
      type: String
    }],
    promptTokens: {
      type: Number,
      default: 0
    },
    completionTokens: {
      type: Number,
      default: 0
    },
    totalCost: {
      type: Number,
      default: 0
    }
  },
  uploadedBy: {
    type: String,
    default: 'system'
  },
  processedAt: {
    type: Date,
    default: null
  },
  lastValidatedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true, // Adds createdAt and updatedAt
  collection: 'pdf_documents'
});

// Indexes for performance
PDFDocumentSchema.index({ classLevel: 1, subject: 1 });
PDFDocumentSchema.index({ processingStatus: 1 });
PDFDocumentSchema.index({ validationStatus: 1 });
PDFDocumentSchema.index({ curriculumBoard: 1 });
PDFDocumentSchema.index({ createdAt: -1 });

// Virtual for extractedContent relationship
PDFDocumentSchema.virtual('extractedContent', {
  ref: 'ExtractedContent',
  localField: '_id',
  foreignField: 'pdfDocumentId'
});

// Instance methods
PDFDocumentSchema.methods.addProcessingLog = function(action, message, details = {}) {
  this.processingLog.push({
    timestamp: new Date(),
    action: action,
    message: message,
    details: details
  });
  return this.save();
};

PDFDocumentSchema.methods.updateProcessingStatus = function(status, message) {
  this.processingStatus = status;
  return this.addProcessingLog(status, message);
};

PDFDocumentSchema.methods.getProcessingProgress = function() {
  const statusSteps = {
    'uploaded': 10,
    'processing': 20,
    'extracting': 40,
    'analyzing': 60,
    'generating_topics': 80,
    'training_ai': 90,
    'completed': 100,
    'failed': 0
  };
  return statusSteps[this.processingStatus] || 0;
};

// Static methods
PDFDocumentSchema.statics.findByClassAndSubject = function(classLevel, subject, curriculumBoard = null) {
  const query = { classLevel, subject };
  if (curriculumBoard) {
    query.curriculumBoard = curriculumBoard;
  }
  return this.find(query);
};

PDFDocumentSchema.statics.getProcessingStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$processingStatus',
        count: { $sum: 1 }
      }
    }
  ]);
};

PDFDocumentSchema.statics.getValidationStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$validationStatus',
        count: { $sum: 1 },
        avgQualityScore: { $avg: '$qualityScore' }
      }
    }
  ]);
};

// Pre-save middleware
PDFDocumentSchema.pre('save', function(next) {
  if (this.isNew) {
    this.addProcessingLog('uploaded', 'PDF document uploaded successfully');
  }
  next();
});

module.exports = mongoose.model('PDFDocument', PDFDocumentSchema);

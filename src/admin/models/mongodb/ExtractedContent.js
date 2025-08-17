const mongoose = require('mongoose');

const ExtractedContentSchema = new mongoose.Schema({
  pdfDocumentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PDFDocument',
    required: true
  },
  chapterNumber: {
    type: Number,
    required: true,
    min: 1
  },
  chapterTitle: {
    type: String,
    required: true,
    maxLength: 300
  },
  pageStart: {
    type: Number,
    required: true,
    min: 1
  },
  pageEnd: {
    type: Number,
    required: true,
    min: 1
  },
  contentType: {
    type: String,
    enum: ['chapter_heading', 'section', 'subsection', 'exercise', 'example', 'definition'],
    default: 'chapter_heading'
  },
  rawContent: {
    type: String,
    required: true
  },
  processedContent: {
    type: String,
    required: true
  },
  learningObjectives: [{
    type: String,
    maxLength: 500
  }],
  difficultyLevel: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'medium'
  },
  estimatedTimeMinutes: {
    type: Number,
    min: 1,
    max: 300,
    default: 30
  },
  confidenceScore: {
    type: Number,
    min: 0,
    max: 1,
    default: 0.5
  },
  extractionMetadata: {
    wordCount: {
      type: Number,
      default: 0
    },
    sentenceCount: {
      type: Number,
      default: 0
    },
    averageWordsPerSentence: {
      type: Number,
      default: 0
    },
    readabilityScore: {
      type: Number,
      default: null
    },
    keyTermsIdentified: [{
      term: String,
      frequency: Number,
      importance: Number
    }],
    hasFormulas: {
      type: Boolean,
      default: false
    },
    hasDiagrams: {
      type: Boolean,
      default: false
    },
    hasExercises: {
      type: Boolean,
      default: false
    }
  },
  aiProcessingNotes: {
    extractionMethod: {
      type: String,
      default: 'gpt-4'
    },
    processingTime: {
      type: Number, // in seconds
      default: null
    },
    qualityFlags: [{
      flag: String,
      severity: {
        type: String,
        enum: ['low', 'medium', 'high']
      },
      description: String
    }]
  }
}, {
  timestamps: true,
  collection: 'extracted_contents'
});

// Indexes
ExtractedContentSchema.index({ pdfDocumentId: 1, chapterNumber: 1 });
ExtractedContentSchema.index({ difficultyLevel: 1 });
ExtractedContentSchema.index({ estimatedTimeMinutes: 1 });
ExtractedContentSchema.index({ confidenceScore: -1 });

// Virtual for topics relationship
ExtractedContentSchema.virtual('topics', {
  ref: 'Topic',
  localField: '_id',
  foreignField: 'extractedContentId'
});

// Virtual for total page count
ExtractedContentSchema.virtual('pageCount').get(function() {
  return this.pageEnd - this.pageStart + 1;
});

// Instance methods
ExtractedContentSchema.methods.calculateReadabilityScore = function() {
  // Simple readability calculation (can be enhanced)
  const avgWordsPerSentence = this.extractionMetadata.averageWordsPerSentence || 15;
  const score = Math.max(0, Math.min(100, 100 - (avgWordsPerSentence - 15) * 2));
  this.extractionMetadata.readabilityScore = score;
  return score;
};

ExtractedContentSchema.methods.addQualityFlag = function(flag, severity, description) {
  this.aiProcessingNotes.qualityFlags.push({
    flag,
    severity,
    description
  });
  return this.save();
};

ExtractedContentSchema.methods.updateDifficultyBasedOnContent = function() {
  const wordCount = this.extractionMetadata.wordCount || 0;
  const avgWordsPerSentence = this.extractionMetadata.averageWordsPerSentence || 15;
  
  // Simple difficulty assessment
  if (wordCount < 200 && avgWordsPerSentence < 12) {
    this.difficultyLevel = 'easy';
  } else if (wordCount > 500 || avgWordsPerSentence > 20) {
    this.difficultyLevel = 'hard';
  } else {
    this.difficultyLevel = 'medium';
  }
  
  return this.save();
};

// Static methods
ExtractedContentSchema.statics.findByPDFDocument = function(pdfDocumentId) {
  return this.find({ pdfDocumentId }).sort({ chapterNumber: 1 });
};

ExtractedContentSchema.statics.findByDifficulty = function(difficultyLevel) {
  return this.find({ difficultyLevel });
};

ExtractedContentSchema.statics.getChapterStats = function(pdfDocumentId) {
  return this.aggregate([
    { $match: { pdfDocumentId: mongoose.Types.ObjectId(pdfDocumentId) } },
    {
      $group: {
        _id: null,
        totalChapters: { $sum: 1 },
        avgConfidenceScore: { $avg: '$confidenceScore' },
        avgEstimatedTime: { $avg: '$estimatedTimeMinutes' },
        difficultyDistribution: {
          $push: '$difficultyLevel'
        }
      }
    }
  ]);
};

// Pre-save middleware
ExtractedContentSchema.pre('save', function(next) {
  // Calculate metadata if not already calculated
  if (this.rawContent && (!this.extractionMetadata.wordCount || this.extractionMetadata.wordCount === 0)) {
    const words = this.rawContent.split(/\s+/).length;
    const sentences = this.rawContent.split(/[.!?]+/).length - 1;
    
    this.extractionMetadata.wordCount = words;
    this.extractionMetadata.sentenceCount = Math.max(1, sentences);
    this.extractionMetadata.averageWordsPerSentence = words / Math.max(1, sentences);
    
    // Calculate readability
    this.calculateReadabilityScore();
  }
  
  // Validate page range
  if (this.pageEnd < this.pageStart) {
    return next(new Error('Page end must be greater than or equal to page start'));
  }
  
  next();
});

module.exports = mongoose.model('ExtractedContent', ExtractedContentSchema);

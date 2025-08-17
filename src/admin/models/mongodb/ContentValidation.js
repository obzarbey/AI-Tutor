const mongoose = require('mongoose');

const ContentValidationSchema = new mongoose.Schema({
  topicId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Topic',
    required: true
  },
  contentType: {
    type: String,
    enum: ['topic', 'chapter', 'example', 'question', 'explanation'],
    default: 'topic'
  },
  validationCriteria: {
    contentAccuracy: {
      weight: {
        type: Number,
        default: 0.3
      },
      description: {
        type: String,
        default: 'Factual accuracy and curriculum alignment'
      }
    },
    pedagogicalQuality: {
      weight: {
        type: Number,
        default: 0.25
      },
      description: {
        type: String,
        default: 'Educational effectiveness and teaching quality'
      }
    },
    ageAppropriateness: {
      weight: {
        type: Number,
        default: 0.2
      },
      description: {
        type: String,
        default: 'Suitable for target age group and cognitive level'
      }
    },
    languageClarity: {
      weight: {
        type: Number,
        default: 0.15
      },
      description: {
        type: String,
        default: 'Clear language and comprehensible explanations'
      }
    },
    completeness: {
      weight: {
        type: Number,
        default: 0.1
      },
      description: {
        type: String,
        default: 'Comprehensive coverage of learning objectives'
      }
    }
  },
  scores: {
    accuracyScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    pedagogicalScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    ageAppropriatenessScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    languageScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    completenessScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    }
  },
  validationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'needs_review'],
    default: 'pending'
  },
  feedback: {
    strengths: [{
      type: String,
      maxLength: 500
    }],
    weaknesses: [{
      type: String,
      maxLength: 500
    }],
    specificIssues: [{
      type: String,
      maxLength: 500
    }],
    generalComments: {
      type: String,
      maxLength: 2000
    }
  },
  improvementSuggestions: [{
    category: {
      type: String,
      enum: ['content', 'structure', 'language', 'examples', 'exercises', 'clarity']
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    suggestion: {
      type: String,
      maxLength: 1000
    },
    actionable: {
      type: Boolean,
      default: true
    }
  }],
  validationMetrics: {
    curriculumAlignment: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor'],
      default: 'good'
    },
    readabilityLevel: {
      type: String,
      enum: ['appropriate', 'too_easy', 'too_difficult'],
      default: 'appropriate'
    },
    conceptualDepth: {
      type: String,
      enum: ['shallow', 'adequate', 'deep', 'too_complex'],
      default: 'adequate'
    },
    exampleQuality: {
      type: String,
      enum: ['excellent', 'good', 'adequate', 'poor', 'missing'],
      default: 'adequate'
    },
    assessmentAlignment: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor'],
      default: 'good'
    }
  },
  aiValidation: {
    modelUsed: {
      type: String,
      default: 'gpt-4'
    },
    validatedAt: {
      type: Date,
      default: Date.now
    },
    prompt: {
      type: String
    },
    response: {
      type: String
    },
    processingTime: {
      type: Number, // in seconds
      default: null
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.8
    }
  },
  humanReview: {
    reviewedBy: {
      type: String,
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    reviewerNotes: {
      type: String,
      maxLength: 2000
    },
    reviewerScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    overrideReason: {
      type: String,
      maxLength: 1000
    }
  },
  approvalWorkflow: {
    approvedBy: {
      type: String,
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    },
    rejectedBy: {
      type: String,
      default: null
    },
    rejectedAt: {
      type: Date,
      default: null
    },
    rejectionReason: {
      type: String,
      maxLength: 1000
    },
    requiresRevalidation: {
      type: Boolean,
      default: false
    },
    revalidationReason: {
      type: String,
      maxLength: 500
    }
  },
  qualityTrends: {
    previousScore: {
      type: Number,
      default: null
    },
    scoreImprovement: {
      type: Number,
      default: null
    },
    validationHistory: [{
      date: Date,
      score: Number,
      status: String,
      notes: String
    }]
  }
}, {
  timestamps: true,
  collection: 'content_validations'
});

// Indexes for performance
ContentValidationSchema.index({ topicId: 1 });
ContentValidationSchema.index({ validationStatus: 1 });
ContentValidationSchema.index({ 'scores.overallScore': -1 });
ContentValidationSchema.index({ 'aiValidation.validatedAt': -1 });
ContentValidationSchema.index({ 'approvalWorkflow.approvedAt': -1 });
ContentValidationSchema.index({ 'humanReview.reviewedAt': -1 });

// Instance methods
ContentValidationSchema.methods.calculateOverallScore = function() {
  const criteria = this.validationCriteria;
  const scores = this.scores;
  
  const weightedSum = 
    scores.accuracyScore * criteria.contentAccuracy.weight +
    scores.pedagogicalScore * criteria.pedagogicalQuality.weight +
    scores.ageAppropriatenessScore * criteria.ageAppropriateness.weight +
    scores.languageScore * criteria.languageClarity.weight +
    scores.completenessScore * criteria.completeness.weight;
  
  this.scores.overallScore = Math.round(weightedSum);
  return this.scores.overallScore;
};

ContentValidationSchema.methods.determineStatus = function() {
  const score = this.scores.overallScore;
  
  if (score >= 85) {
    this.validationStatus = 'approved';
  } else if (score >= 70) {
    this.validationStatus = 'needs_review';
  } else {
    this.validationStatus = 'rejected';
  }
  
  return this.validationStatus;
};

ContentValidationSchema.methods.approve = function(approverName, notes = '') {
  this.validationStatus = 'approved';
  this.approvalWorkflow.approvedBy = approverName;
  this.approvalWorkflow.approvedAt = new Date();
  this.humanReview.reviewerNotes = notes;
  
  // Add to validation history
  this.qualityTrends.validationHistory.push({
    date: new Date(),
    score: this.scores.overallScore,
    status: 'approved',
    notes: notes
  });
  
  return this.save();
};

ContentValidationSchema.methods.reject = function(rejectorName, reason) {
  this.validationStatus = 'rejected';
  this.approvalWorkflow.rejectedBy = rejectorName;
  this.approvalWorkflow.rejectedAt = new Date();
  this.approvalWorkflow.rejectionReason = reason;
  
  // Add to validation history
  this.qualityTrends.validationHistory.push({
    date: new Date(),
    score: this.scores.overallScore,
    status: 'rejected',
    notes: reason
  });
  
  return this.save();
};

ContentValidationSchema.methods.addImprovementSuggestion = function(category, suggestion, priority = 'medium') {
  this.improvementSuggestions.push({
    category,
    suggestion,
    priority,
    actionable: true
  });
  return this.save();
};

ContentValidationSchema.methods.trackScoreImprovement = function() {
  if (this.qualityTrends.previousScore) {
    this.qualityTrends.scoreImprovement = 
      this.scores.overallScore - this.qualityTrends.previousScore;
  }
  return this.qualityTrends.scoreImprovement;
};

ContentValidationSchema.methods.generateValidationReport = function() {
  return {
    topicId: this.topicId,
    overallScore: this.scores.overallScore,
    status: this.validationStatus,
    breakdown: {
      accuracy: this.scores.accuracyScore,
      pedagogical: this.scores.pedagogicalScore,
      ageAppropriate: this.scores.ageAppropriatenessScore,
      language: this.scores.languageScore,
      completeness: this.scores.completenessScore
    },
    metrics: this.validationMetrics,
    feedback: this.feedback,
    suggestions: this.improvementSuggestions,
    aiValidation: {
      model: this.aiValidation.modelUsed,
      confidence: this.aiValidation.confidence,
      validatedAt: this.aiValidation.validatedAt
    },
    humanReview: this.humanReview,
    trends: this.qualityTrends
  };
};

// Static methods
ContentValidationSchema.statics.findByStatus = function(status) {
  return this.find({ validationStatus: status });
};

ContentValidationSchema.statics.findHighQuality = function(minScore = 85) {
  return this.find({ 'scores.overallScore': { $gte: minScore } });
};

ContentValidationSchema.statics.getValidationStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$validationStatus',
        count: { $sum: 1 },
        avgScore: { $avg: '$scores.overallScore' },
        minScore: { $min: '$scores.overallScore' },
        maxScore: { $max: '$scores.overallScore' }
      }
    }
  ]);
};

ContentValidationSchema.statics.getQualityTrends = function(days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    { $match: { 'aiValidation.validatedAt': { $gte: startDate } } },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$aiValidation.validatedAt' }
        },
        avgScore: { $avg: '$scores.overallScore' },
        count: { $sum: 1 }
      }
    },
    { $sort: { '_id': 1 } }
  ]);
};

ContentValidationSchema.statics.getValidationReport = function(topicId) {
  return this.findOne({ topicId })
    .populate('topicId', 'topicTitle chapterTitle classLevel subject')
    .then(validation => validation ? validation.generateValidationReport() : null);
};

// Pre-save middleware
ContentValidationSchema.pre('save', function(next) {
  // Calculate overall score before saving
  if (this.isModified('scores') || this.isNew) {
    this.calculateOverallScore();
    this.determineStatus();
  }
  
  // Track score improvement
  if (this.isModified('scores.overallScore') && !this.isNew) {
    this.trackScoreImprovement();
  }
  
  next();
});

module.exports = mongoose.model('ContentValidation', ContentValidationSchema);

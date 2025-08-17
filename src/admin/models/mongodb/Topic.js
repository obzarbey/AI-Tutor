const mongoose = require('mongoose');

const TopicSchema = new mongoose.Schema({
  extractedContentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExtractedContent',
    required: true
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
  topicNumber: {
    type: Number,
    required: true,
    min: 1
  },
  topicTitle: {
    type: String,
    required: true,
    maxLength: 300
  },
  topicContent: {
    type: String,
    required: true
  },
  learningObjectives: [{
    type: String,
    maxLength: 500
  }],
  keyConcepts: [{
    type: String,
    maxLength: 200
  }],
  examples: [{
    title: {
      type: String,
      maxLength: 200
    },
    content: {
      type: String,
      maxLength: 1000
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    }
  }],
  practiceQuestions: [{
    question: {
      type: String,
      required: true,
      maxLength: 500
    },
    type: {
      type: String,
      enum: ['multiple_choice', 'short_answer', 'long_answer', 'numerical', 'true_false'],
      default: 'short_answer'
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    },
    options: [{
      type: String,
      maxLength: 200
    }],
    correctAnswer: {
      type: String,
      maxLength: 500
    },
    explanation: {
      type: String,
      maxLength: 1000
    },
    points: {
      type: Number,
      min: 1,
      max: 10,
      default: 1
    }
  }],
  difficultyLevel: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'medium'
  },
  estimatedTimeMinutes: {
    type: Number,
    min: 1,
    max: 180,
    default: 25
  },
  pageReferences: {
    type: String,
    maxLength: 100
  },
  prerequisites: [{
    type: String,
    maxLength: 300
  }],
  teachingNotes: {
    type: String,
    maxLength: 2000
  },
  commonMistakes: [{
    mistake: {
      type: String,
      maxLength: 300
    },
    explanation: {
      type: String,
      maxLength: 500
    },
    correction: {
      type: String,
      maxLength: 500
    }
  }],
  assessmentCriteria: {
    knowledgeLevel: {
      type: String,
      enum: ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'],
      default: 'understand'
    },
    cognitiveLoad: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    bloomsTaxonomy: [{
      type: String,
      enum: ['knowledge', 'comprehension', 'application', 'analysis', 'synthesis', 'evaluation']
    }]
  },
  multimedia: {
    hasImages: {
      type: Boolean,
      default: false
    },
    hasVideos: {
      type: Boolean,
      default: false
    },
    hasAudio: {
      type: Boolean,
      default: false
    },
    hasInteractiveElements: {
      type: Boolean,
      default: false
    },
    attachments: [{
      type: {
        type: String,
        enum: ['image', 'video', 'audio', 'pdf', 'interactive']
      },
      url: String,
      caption: String,
      description: String
    }]
  },
  aiGeneration: {
    generatedBy: {
      type: String,
      default: 'gpt-4'
    },
    generatedAt: {
      type: Date,
      default: Date.now
    },
    prompt: {
      type: String
    },
    tokens: {
      input: {
        type: Number,
        default: 0
      },
      output: {
        type: Number,
        default: 0
      }
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.8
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
  collection: 'topics'
});

// Indexes for performance
TopicSchema.index({ extractedContentId: 1, topicNumber: 1 });
TopicSchema.index({ classLevel: 1, subject: 1 });
TopicSchema.index({ difficultyLevel: 1 });
TopicSchema.index({ estimatedTimeMinutes: 1 });
TopicSchema.index({ 'aiGeneration.confidence': -1 });
TopicSchema.index({ chapterNumber: 1, topicNumber: 1 });

// Text index for search
TopicSchema.index({
  topicTitle: 'text',
  topicContent: 'text',
  keyConcepts: 'text'
});

// Virtual for validations relationship
TopicSchema.virtual('validations', {
  ref: 'ContentValidation',
  localField: '_id',
  foreignField: 'topicId'
});

// Virtual for knowledge base relationship
TopicSchema.virtual('knowledgeBase', {
  ref: 'AIKnowledgeBase',
  localField: '_id',
  foreignField: 'topicId'
});

// Instance methods
TopicSchema.methods.addPracticeQuestion = function(questionData) {
  this.practiceQuestions.push(questionData);
  return this.save();
};

TopicSchema.methods.addExample = function(exampleData) {
  this.examples.push(exampleData);
  return this.save();
};

TopicSchema.methods.addCommonMistake = function(mistakeData) {
  this.commonMistakes.push(mistakeData);
  return this.save();
};

TopicSchema.methods.updateDifficulty = function() {
  // Calculate difficulty based on various factors
  let difficultyScore = 0;
  
  // Content length factor
  const contentLength = this.topicContent.length;
  if (contentLength > 2000) difficultyScore += 2;
  else if (contentLength > 1000) difficultyScore += 1;
  
  // Concepts count factor
  if (this.keyConcepts.length > 8) difficultyScore += 2;
  else if (this.keyConcepts.length > 5) difficultyScore += 1;
  
  // Prerequisites factor
  if (this.prerequisites.length > 3) difficultyScore += 1;
  
  // Time factor
  if (this.estimatedTimeMinutes > 60) difficultyScore += 2;
  else if (this.estimatedTimeMinutes > 30) difficultyScore += 1;
  
  // Assessment criteria factor
  if (this.assessmentCriteria.cognitiveLoad === 'high') difficultyScore += 2;
  else if (this.assessmentCriteria.cognitiveLoad === 'medium') difficultyScore += 1;
  
  // Determine final difficulty
  if (difficultyScore <= 2) this.difficultyLevel = 'easy';
  else if (difficultyScore <= 5) this.difficultyLevel = 'medium';
  else this.difficultyLevel = 'hard';
  
  return this.save();
};

TopicSchema.methods.calculateCompletionTime = function(studentLevel = 'average') {
  let baseTime = this.estimatedTimeMinutes;
  
  // Adjust based on student level
  const adjustments = {
    'beginner': 1.5,
    'average': 1.0,
    'advanced': 0.7
  };
  
  baseTime *= adjustments[studentLevel] || 1.0;
  
  // Adjust based on difficulty
  if (this.difficultyLevel === 'hard') baseTime *= 1.3;
  else if (this.difficultyLevel === 'easy') baseTime *= 0.8;
  
  return Math.round(baseTime);
};

// Static methods
TopicSchema.statics.findByChapter = function(extractedContentId) {
  return this.find({ extractedContentId }).sort({ topicNumber: 1 });
};

TopicSchema.statics.findByClassAndSubject = function(classLevel, subject) {
  return this.find({ classLevel, subject }).sort({ chapterNumber: 1, topicNumber: 1 });
};

TopicSchema.statics.searchTopics = function(query, filters = {}) {
  const searchQuery = { $text: { $search: query } };
  
  // Add filters
  if (filters.classLevel) searchQuery.classLevel = filters.classLevel;
  if (filters.subject) searchQuery.subject = filters.subject;
  if (filters.difficulty) searchQuery.difficultyLevel = filters.difficulty;
  
  return this.find(searchQuery, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } });
};

TopicSchema.statics.getTopicStats = function(classLevel, subject) {
  return this.aggregate([
    { $match: { classLevel, subject } },
    {
      $group: {
        _id: '$difficultyLevel',
        count: { $sum: 1 },
        avgTime: { $avg: '$estimatedTimeMinutes' },
        avgConfidence: { $avg: '$aiGeneration.confidence' }
      }
    }
  ]);
};

TopicSchema.statics.getLearningPath = function(classLevel, subject, startChapter = 1, endChapter = null) {
  const matchQuery = { classLevel, subject, chapterNumber: { $gte: startChapter } };
  if (endChapter) matchQuery.chapterNumber.$lte = endChapter;
  
  return this.find(matchQuery)
    .sort({ chapterNumber: 1, topicNumber: 1 })
    .select('topicTitle chapterTitle difficultyLevel estimatedTimeMinutes prerequisites');
};

// Pre-save middleware
TopicSchema.pre('save', function(next) {
  // Auto-update difficulty if content has changed
  if (this.isModified('topicContent') || this.isModified('keyConcepts') || this.isModified('estimatedTimeMinutes')) {
    this.updateDifficulty();
  }
  
  // Ensure chapter and topic numbers are consistent
  if (this.topicNumber < 1) {
    return next(new Error('Topic number must be at least 1'));
  }
  
  next();
});

module.exports = mongoose.model('Topic', TopicSchema);

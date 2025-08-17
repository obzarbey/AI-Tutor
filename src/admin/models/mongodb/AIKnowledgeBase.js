const mongoose = require('mongoose');

const AIKnowledgeBaseSchema = new mongoose.Schema({
  topicId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Topic',
    required: true
  },
  knowledgeChunk: {
    type: String,
    required: true,
    maxLength: 8000
  },
  chunkType: {
    type: String,
    enum: ['concept_explanation', 'example', 'definition', 'formula', 'procedure', 'fact', 'relationship', 'application'],
    required: true
  },
  embeddings: {
    vector: [{
      type: Number
    }],
    model: {
      type: String,
      default: 'text-embedding-ada-002'
    },
    dimension: {
      type: Number,
      default: 1536
    },
    generatedAt: {
      type: Date,
      default: Date.now
    }
  },
  confidenceScore: {
    type: Number,
    min: 0,
    max: 1,
    required: true,
    default: 0.8
  },
  teachingContext: {
    type: String,
    maxLength: 1000
  },
  metadata: {
    classLevel: {
      type: Number,
      min: 1,
      max: 12
    },
    subject: {
      type: String,
      enum: ['Mathematics', 'Science', 'English', 'Social Studies', 'Hindi', 'Physics', 'Chemistry', 'Biology', 'History', 'Geography', 'Civics', 'Economics']
    },
    chapterNumber: {
      type: Number,
      min: 1
    },
    topicNumber: {
      type: Number,
      min: 1
    },
    difficultyLevel: {
      type: String,
      enum: ['easy', 'medium', 'hard']
    },
    keywords: [{
      type: String,
      maxLength: 50
    }],
    concepts: [{
      type: String,
      maxLength: 100
    }],
    bloomsTaxonomy: [{
      type: String,
      enum: ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create']
    }]
  },
  usage: {
    searchCount: {
      type: Number,
      default: 0
    },
    retrievalCount: {
      type: Number,
      default: 0
    },
    successfulMatches: {
      type: Number,
      default: 0
    },
    lastAccessed: {
      type: Date,
      default: null
    },
    averageRelevanceScore: {
      type: Number,
      min: 0,
      max: 1,
      default: null
    }
  },
  quality: {
    accuracyScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    clarityScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    completenessScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    relevanceScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    overallQuality: {
      type: Number,
      min: 0,
      max: 100,
      default: null
    },
    qualityFlags: [{
      flag: String,
      severity: {
        type: String,
        enum: ['low', 'medium', 'high']
      },
      description: String,
      flaggedAt: {
        type: Date,
        default: Date.now
      }
    }]
  },
  vectorStorage: {
    pineconeId: {
      type: String,
      unique: true,
      sparse: true
    },
    vectorDbNamespace: {
      type: String,
      default: 'ai-tutor-knowledge'
    },
    isStored: {
      type: Boolean,
      default: false
    },
    storageMetadata: {
      storedAt: {
        type: Date,
        default: null
      },
      lastUpdated: {
        type: Date,
        default: null
      },
      storageError: {
        type: String,
        default: null
      }
    }
  },
  aiGeneration: {
    sourceModel: {
      type: String,
      default: 'gpt-4'
    },
    extractionMethod: {
      type: String,
      enum: ['direct_extraction', 'ai_synthesis', 'manual_curation', 'hybrid'],
      default: 'ai_synthesis'
    },
    generatedAt: {
      type: Date,
      default: Date.now
    },
    prompt: {
      type: String
    },
    processingTime: {
      type: Number, // in seconds
      default: null
    },
    tokenUsage: {
      input: {
        type: Number,
        default: 0
      },
      output: {
        type: Number,
        default: 0
      }
    }
  },
  relationships: {
    parentConcepts: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIKnowledgeBase'
    }],
    childConcepts: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIKnowledgeBase'
    }],
    relatedConcepts: [{
      knowledgeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AIKnowledgeBase'
      },
      relationshipType: {
        type: String,
        enum: ['prerequisite', 'follows', 'related', 'example_of', 'applies_to']
      },
      strength: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.5
      }
    }]
  }
}, {
  timestamps: true,
  collection: 'ai_knowledge_base'
});

// Indexes for performance
AIKnowledgeBaseSchema.index({ topicId: 1 });
AIKnowledgeBaseSchema.index({ chunkType: 1 });
AIKnowledgeBaseSchema.index({ confidenceScore: -1 });
AIKnowledgeBaseSchema.index({ 'metadata.classLevel': 1, 'metadata.subject': 1 });
AIKnowledgeBaseSchema.index({ 'metadata.keywords': 1 });
AIKnowledgeBaseSchema.index({ 'metadata.concepts': 1 });
AIKnowledgeBaseSchema.index({ 'usage.searchCount': -1 });
AIKnowledgeBaseSchema.index({ 'quality.overallQuality': -1 });
AIKnowledgeBaseSchema.index({ 'vectorStorage.pineconeId': 1 });

// Text search index
AIKnowledgeBaseSchema.index({
  knowledgeChunk: 'text',
  teachingContext: 'text',
  'metadata.keywords': 'text'
});

// Instance methods
AIKnowledgeBaseSchema.methods.generateEmbedding = async function() {
  try {
    const openai = require('openai');
    const client = new openai.OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    
    const response = await client.embeddings.create({
      model: 'text-embedding-ada-002',
      input: this.knowledgeChunk
    });
    
    this.embeddings.vector = response.data[0].embedding;
    this.embeddings.generatedAt = new Date();
    
    return this.embeddings.vector;
  } catch (error) {
    console.error('Error generating embedding:', error);
    throw error;
  }
};

AIKnowledgeBaseSchema.methods.storeToPinecone = async function() {
  try {
    if (!this.embeddings.vector || this.embeddings.vector.length === 0) {
      await this.generateEmbedding();
    }
    
    // Store to Pinecone (implementation would depend on Pinecone client)
    const pineconeId = `knowledge_${this._id}`;
    
    // Mock Pinecone storage - replace with actual implementation
    this.vectorStorage.pineconeId = pineconeId;
    this.vectorStorage.isStored = true;
    this.vectorStorage.storageMetadata.storedAt = new Date();
    
    return this.save();
  } catch (error) {
    this.vectorStorage.storageMetadata.storageError = error.message;
    throw error;
  }
};

AIKnowledgeBaseSchema.methods.updateUsageStats = function(operation, relevanceScore = null) {
  switch (operation) {
    case 'search':
      this.usage.searchCount++;
      break;
    case 'retrieve':
      this.usage.retrievalCount++;
      this.usage.lastAccessed = new Date();
      if (relevanceScore) {
        this.updateAverageRelevance(relevanceScore);
      }
      break;
    case 'match':
      this.usage.successfulMatches++;
      break;
  }
  return this.save();
};

AIKnowledgeBaseSchema.methods.updateAverageRelevance = function(newScore) {
  if (this.usage.averageRelevanceScore === null) {
    this.usage.averageRelevanceScore = newScore;
  } else {
    // Weighted average with more weight to recent scores
    this.usage.averageRelevanceScore = 
      (this.usage.averageRelevanceScore * 0.7) + (newScore * 0.3);
  }
};

AIKnowledgeBaseSchema.methods.calculateQualityScore = function() {
  const scores = [
    this.quality.accuracyScore,
    this.quality.clarityScore,
    this.quality.completenessScore,
    this.quality.relevanceScore
  ].filter(score => score !== null);
  
  if (scores.length > 0) {
    this.quality.overallQuality = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  }
  
  return this.quality.overallQuality;
};

AIKnowledgeBaseSchema.methods.addQualityFlag = function(flag, severity, description) {
  this.quality.qualityFlags.push({
    flag,
    severity,
    description,
    flaggedAt: new Date()
  });
  return this.save();
};

AIKnowledgeBaseSchema.methods.addRelationship = function(relatedKnowledgeId, relationshipType, strength = 0.5) {
  this.relationships.relatedConcepts.push({
    knowledgeId: relatedKnowledgeId,
    relationshipType,
    strength
  });
  return this.save();
};

// Static methods
AIKnowledgeBaseSchema.statics.findByTopic = function(topicId) {
  return this.find({ topicId }).sort({ confidenceScore: -1 });
};

AIKnowledgeBaseSchema.statics.findByChunkType = function(chunkType) {
  return this.find({ chunkType }).sort({ confidenceScore: -1 });
};

AIKnowledgeBaseSchema.statics.searchByKeywords = function(keywords, classLevel = null, subject = null) {
  const query = { 'metadata.keywords': { $in: keywords } };
  if (classLevel) query['metadata.classLevel'] = classLevel;
  if (subject) query['metadata.subject'] = subject;
  
  return this.find(query).sort({ confidenceScore: -1 });
};

AIKnowledgeBaseSchema.statics.findSimilarContent = function(embedding, limit = 10, minScore = 0.7) {
  // This would typically use vector similarity search
  // For now, return based on confidence score and keywords
  return this.find({ confidenceScore: { $gte: minScore } })
    .limit(limit)
    .sort({ confidenceScore: -1 });
};

AIKnowledgeBaseSchema.statics.getUsageStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$chunkType',
        totalChunks: { $sum: 1 },
        avgSearchCount: { $avg: '$usage.searchCount' },
        avgRetrievalCount: { $avg: '$usage.retrievalCount' },
        avgConfidence: { $avg: '$confidenceScore' },
        avgQuality: { $avg: '$quality.overallQuality' }
      }
    }
  ]);
};

AIKnowledgeBaseSchema.statics.getQualityDistribution = function() {
  return this.aggregate([
    {
      $bucket: {
        groupBy: '$quality.overallQuality',
        boundaries: [0, 20, 40, 60, 80, 100],
        default: 'unscored',
        output: {
          count: { $sum: 1 },
          avgConfidence: { $avg: '$confidenceScore' }
        }
      }
    }
  ]);
};

AIKnowledgeBaseSchema.statics.getTopPerformingChunks = function(limit = 10) {
  return this.find({})
    .sort({
      'usage.successfulMatches': -1,
      'usage.averageRelevanceScore': -1,
      confidenceScore: -1
    })
    .limit(limit);
};

AIKnowledgeBaseSchema.statics.findConceptHierarchy = function(rootConceptId) {
  return this.aggregate([
    { $match: { _id: mongoose.Types.ObjectId(rootConceptId) } },
    {
      $graphLookup: {
        from: 'ai_knowledge_base',
        startWith: '$_id',
        connectFromField: '_id',
        connectToField: 'relationships.parentConcepts',
        as: 'hierarchy'
      }
    }
  ]);
};

// Pre-save middleware
AIKnowledgeBaseSchema.pre('save', function(next) {
  // Auto-generate metadata from topic if not provided
  if (this.isNew && this.topicId && !this.metadata.classLevel) {
    // Populate metadata from topic - would need to fetch topic data
    // This is a placeholder for the actual implementation
  }
  
  // Calculate overall quality if individual scores are available
  if (this.isModified('quality') && this.quality.overallQuality === null) {
    this.calculateQualityScore();
  }
  
  // Validate embedding vector dimensions
  if (this.embeddings.vector && this.embeddings.vector.length !== this.embeddings.dimension) {
    return next(new Error(`Embedding vector dimension mismatch. Expected ${this.embeddings.dimension}, got ${this.embeddings.vector.length}`));
  }
  
  next();
});

// Post-save middleware
AIKnowledgeBaseSchema.post('save', function(doc) {
  // Auto-store to vector database after saving
  if (doc.embeddings.vector && doc.embeddings.vector.length > 0 && !doc.vectorStorage.isStored) {
    doc.storeToPinecone().catch(error => {
      console.error('Error storing to Pinecone:', error);
    });
  }
});

module.exports = mongoose.model('AIKnowledgeBase', AIKnowledgeBaseSchema);

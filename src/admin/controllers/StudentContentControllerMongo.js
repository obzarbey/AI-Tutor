const { models } = require('../models/mongodb');
const logger = require('../../utils/logger');
const openaiService = require('../../services/openaiService');
const vectorService = require('../../services/vectorService');

class StudentContentControllerMongo {
  /**
   * Get available subjects and classes
   */
  async getAvailableContent(req, res) {
    try {
      // Get available content from processed documents
      const contentSummary = await models.PDFDocument.aggregate([
        { 
          $match: { 
            processingStatus: 'completed' 
          } 
        },
        {
          $group: {
            _id: {
              classLevel: '$classLevel',
              subject: '$subject',
              curriculumBoard: '$curriculumBoard'
            },
            documentCount: { $sum: 1 },
            totalTopics: { $sum: '$topicsGenerated' },
            avgConfidence: { $avg: '$aiConfidenceScore' }
          }
        },
        {
          $group: {
            _id: '$_id.classLevel',
            subjects: {
              $push: {
                subject: '$_id.subject',
                curriculumBoard: '$_id.curriculumBoard',
                documentCount: '$documentCount',
                totalTopics: '$totalTopics',
                avgConfidence: '$avgConfidence'
              }
            }
          }
        },
        { $sort: { '_id': 1 } }
      ]);

      res.status(200).json({
        success: true,
        data: {
          availableContent: contentSummary,
          totalClasses: contentSummary.length,
          totalSubjects: contentSummary.reduce((sum, cls) => sum + cls.subjects.length, 0)
        }
      });
    } catch (error) {
      logger.error('Error getting available content', {
        controller: 'student-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get available content',
        error: error.message
      });
    }
  }

  /**
   * Get chapters for a specific class and subject
   */
  async getChapters(req, res) {
    try {
      const { classLevel, subject } = req.params;

      if (!classLevel || !subject) {
        return res.status(400).json({
          success: false,
          message: 'Class level and subject are required'
        });
      }

      // Get documents for this class and subject
      const documents = await models.PDFDocument.find({
        classLevel: parseInt(classLevel),
        subject: subject,
        processingStatus: 'completed'
      }).select('_id originalName');

      const documentIds = documents.map(d => d._id);

      // Get chapters from extracted content
      const chapters = await models.ExtractedContent.find({
        pdfDocumentId: { $in: documentIds }
      })
      .populate('pdfDocumentId', 'originalName curriculumBoard')
      .populate({
        path: 'topics',
        select: 'topicNumber topicTitle difficultyLevel estimatedTimeMinutes'
      })
      .sort({ chapterNumber: 1 });

      // Group by chapter and aggregate data
      const chaptersMap = new Map();
      
      chapters.forEach(chapter => {
        const key = `${chapter.chapterNumber}-${chapter.chapterTitle}`;
        
        if (!chaptersMap.has(key)) {
          chaptersMap.set(key, {
            chapterNumber: chapter.chapterNumber,
            chapterTitle: chapter.chapterTitle,
            totalTopics: 0,
            estimatedTimeMinutes: 0,
            difficultyDistribution: { easy: 0, medium: 0, hard: 0 },
            documents: [],
            topics: []
          });
        }

        const chapterData = chaptersMap.get(key);
        
        // Add document info
        chapterData.documents.push({
          id: chapter.pdfDocumentId._id,
          name: chapter.pdfDocumentId.originalName,
          curriculumBoard: chapter.pdfDocumentId.curriculumBoard
        });

        // Add topics
        if (chapter.topics) {
          chapterData.topics.push(...chapter.topics);
          chapterData.totalTopics += chapter.topics.length;
          chapterData.estimatedTimeMinutes += chapter.topics.reduce((sum, topic) => sum + (topic.estimatedTimeMinutes || 0), 0);
          
          // Update difficulty distribution
          chapter.topics.forEach(topic => {
            if (topic.difficultyLevel) {
              chapterData.difficultyDistribution[topic.difficultyLevel]++;
            }
          });
        }
      });

      const chaptersArray = Array.from(chaptersMap.values())
        .sort((a, b) => a.chapterNumber - b.chapterNumber);

      res.status(200).json({
        success: true,
        data: {
          classLevel: parseInt(classLevel),
          subject,
          chapters: chaptersArray,
          totalChapters: chaptersArray.length,
          totalTopics: chaptersArray.reduce((sum, ch) => sum + ch.totalTopics, 0)
        }
      });
    } catch (error) {
      logger.error('Error getting chapters', {
        controller: 'student-content-mongo',
        classLevel: req.params.classLevel,
        subject: req.params.subject,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get chapters',
        error: error.message
      });
    }
  }

  /**
   * Get topics for a specific chapter
   */
  async getTopics(req, res) {
    try {
      const { classLevel, subject, chapterNumber } = req.params;
      const { difficulty, sortBy = 'topicNumber' } = req.query;

      // Get documents for this class and subject
      const documents = await models.PDFDocument.find({
        classLevel: parseInt(classLevel),
        subject: subject,
        processingStatus: 'completed'
      });

      const documentIds = documents.map(d => d._id);

      // Get extracted content for this chapter
      const extractedContent = await models.ExtractedContent.find({
        pdfDocumentId: { $in: documentIds },
        chapterNumber: parseInt(chapterNumber)
      });

      const contentIds = extractedContent.map(c => c._id);

      // Build topic filter
      const topicFilter = { extractedContentId: { $in: contentIds } };
      if (difficulty) topicFilter.difficultyLevel = difficulty;

      // Get topics
      const topics = await models.Topic.find(topicFilter)
        .populate('extractedContentId', 'chapterTitle pageStart pageEnd')
        .sort({ [sortBy]: 1 })
        .lean();

      // Enhance topics with learning progress (if user context is available)
      const enhancedTopics = topics.map(topic => ({
        ...topic,
        learningProgress: {
          completed: false, // This would come from user progress tracking
          timeSpent: 0,
          lastAccessed: null,
          masteryLevel: 0
        },
        studyMaterials: {
          hasExamples: topic.examples && topic.examples.length > 0,
          hasPracticeQuestions: topic.practiceQuestions && topic.practiceQuestions.length > 0,
          hasCommonMistakes: topic.commonMistakes && topic.commonMistakes.length > 0
        }
      }));

      res.status(200).json({
        success: true,
        data: {
          classLevel: parseInt(classLevel),
          subject,
          chapterNumber: parseInt(chapterNumber),
          chapterTitle: extractedContent[0]?.chapterTitle || '',
          topics: enhancedTopics,
          summary: {
            totalTopics: topics.length,
            difficultyDistribution: topics.reduce((acc, topic) => {
              acc[topic.difficultyLevel] = (acc[topic.difficultyLevel] || 0) + 1;
              return acc;
            }, {}),
            estimatedTotalTime: topics.reduce((sum, topic) => sum + (topic.estimatedTimeMinutes || 0), 0)
          }
        }
      });
    } catch (error) {
      logger.error('Error getting topics', {
        controller: 'student-content-mongo',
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
   * Get detailed topic content for learning
   */
  async getTopicContent(req, res) {
    try {
      const { topicId } = req.params;

      const topic = await models.Topic.findById(topicId)
        .populate('extractedContentId', 'chapterTitle chapterNumber pageStart pageEnd')
        .lean();

      if (!topic) {
        return res.status(404).json({
          success: false,
          message: 'Topic not found'
        });
      }

      // Get related knowledge base entries for enhanced learning
      const knowledgeEntries = await models.AIKnowledgeBase.find({
        topicId: topicId
      }).select('knowledgeChunk chunkType teachingContext confidenceScore').lean();

      // Organize knowledge by type
      const organizedKnowledge = knowledgeEntries.reduce((acc, entry) => {
        if (!acc[entry.chunkType]) acc[entry.chunkType] = [];
        acc[entry.chunkType].push({
          content: entry.knowledgeChunk,
          context: entry.teachingContext,
          confidence: entry.confidenceScore
        });
        return acc;
      }, {});

      const topicContent = {
        ...topic,
        enhancedContent: {
          conceptExplanations: organizedKnowledge.concept_explanation || [],
          definitions: organizedKnowledge.definition || [],
          additionalExamples: organizedKnowledge.example || [],
          relatedConcepts: organizedKnowledge.related_concept || []
        },
        navigation: {
          previousTopic: await this.getPreviousTopic(topic),
          nextTopic: await this.getNextTopic(topic)
        },
        studyGuide: {
          estimatedStudyTime: topic.estimatedTimeMinutes,
          difficulty: topic.difficultyLevel,
          prerequisites: topic.prerequisites || [],
          learningObjectives: topic.learningObjectives || [],
          keyTakeaways: topic.keyConcepts || []
        }
      };

      res.status(200).json({
        success: true,
        data: topicContent
      });
    } catch (error) {
      logger.error('Error getting topic content', {
        controller: 'student-content-mongo',
        topicId: req.params.topicId,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get topic content',
        error: error.message
      });
    }
  }

  /**
   * Search content across all available materials
   */
  async searchContent(req, res) {
    try {
      const { 
        query, 
        classLevel, 
        subject, 
        contentType = 'all',
        limit = 20 
      } = req.query;

      if (!query || query.length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Search query must be at least 3 characters long'
        });
      }

      const searchResults = {
        topics: [],
        chapters: [],
        concepts: [],
        totalResults: 0
      };

      // Build base filter for approved content
      const baseFilter = {};
      if (classLevel) baseFilter.classLevel = parseInt(classLevel);
      if (subject) baseFilter.subject = subject;

      // Search in topics
      if (contentType === 'all' || contentType === 'topics') {
        const topicQuery = {
          ...baseFilter,
          $or: [
            { topicTitle: { $regex: query, $options: 'i' } },
            { topicContent: { $regex: query, $options: 'i' } },
            { keyConcepts: { $regex: query, $options: 'i' } },
            { learningObjectives: { $regex: query, $options: 'i' } }
          ]
        };

        const topics = await models.Topic.find(topicQuery)
          .populate('extractedContentId', 'chapterTitle chapterNumber')
          .limit(parseInt(limit))
          .select('topicTitle topicContent difficultyLevel estimatedTimeMinutes chapterNumber chapterTitle')
          .lean();

        searchResults.topics = topics.map(topic => ({
          ...topic,
          type: 'topic',
          relevanceScore: this.calculateRelevanceScore(query, topic.topicTitle + ' ' + topic.topicContent)
        }));
      }

      // Search in knowledge base for concept explanations
      if (contentType === 'all' || contentType === 'concepts') {
        // First, try vector search if embeddings are available
        try {
          const searchEmbedding = await vectorService.generateEmbedding(query);
          const vectorResults = await models.AIKnowledgeBase.find({
            'embeddings.vector': { $exists: true },
            'metadata.classLevel': classLevel ? parseInt(classLevel) : { $exists: true },
            'metadata.subject': subject ? subject : { $exists: true }
          })
          .limit(10)
          .lean();

          // Calculate cosine similarity (simplified)
          const conceptResults = vectorResults
            .map(result => ({
              content: result.knowledgeChunk,
              context: result.teachingContext,
              chunkType: result.chunkType,
              confidence: result.confidenceScore,
              relevanceScore: 0.8, // Placeholder for actual vector similarity
              type: 'concept'
            }))
            .slice(0, 5);

          searchResults.concepts = conceptResults;
        } catch (vectorError) {
          // Fallback to text search
          const conceptQuery = {
            knowledgeChunk: { $regex: query, $options: 'i' }
          };

          if (classLevel) conceptQuery['metadata.classLevel'] = parseInt(classLevel);
          if (subject) conceptQuery['metadata.subject'] = subject;

          const concepts = await models.AIKnowledgeBase.find(conceptQuery)
            .limit(5)
            .select('knowledgeChunk teachingContext chunkType confidenceScore')
            .lean();

          searchResults.concepts = concepts.map(concept => ({
            content: concept.knowledgeChunk,
            context: concept.teachingContext,
            chunkType: concept.chunkType,
            confidence: concept.confidenceScore,
            relevanceScore: this.calculateRelevanceScore(query, concept.knowledgeChunk),
            type: 'concept'
          }));
        }
      }

      // Search in chapter titles and content
      if (contentType === 'all' || contentType === 'chapters') {
        const chapterFilter = {
          $or: [
            { chapterTitle: { $regex: query, $options: 'i' } },
            { processedContent: { $regex: query, $options: 'i' } }
          ]
        };

        // Get documents that match class/subject
        if (classLevel || subject) {
          const docFilter = {};
          if (classLevel) docFilter.classLevel = parseInt(classLevel);
          if (subject) docFilter.subject = subject;
          
          const matchingDocs = await models.PDFDocument.find(docFilter).select('_id');
          chapterFilter.pdfDocumentId = { $in: matchingDocs.map(d => d._id) };
        }

        const chapters = await models.ExtractedContent.find(chapterFilter)
          .populate('pdfDocumentId', 'classLevel subject originalName')
          .limit(parseInt(limit))
          .select('chapterTitle chapterNumber processedContent difficultyLevel')
          .lean();

        searchResults.chapters = chapters.map(chapter => ({
          ...chapter,
          type: 'chapter',
          relevanceScore: this.calculateRelevanceScore(query, chapter.chapterTitle + ' ' + chapter.processedContent)
        }));
      }

      // Calculate total results and sort by relevance
      searchResults.totalResults = 
        searchResults.topics.length + 
        searchResults.chapters.length + 
        searchResults.concepts.length;

      // Combine and sort all results by relevance
      const allResults = [
        ...searchResults.topics,
        ...searchResults.chapters,
        ...searchResults.concepts
      ].sort((a, b) => b.relevanceScore - a.relevanceScore);

      res.status(200).json({
        success: true,
        data: {
          query,
          results: searchResults,
          combinedResults: allResults.slice(0, parseInt(limit)),
          searchMetadata: {
            totalResults: searchResults.totalResults,
            searchTime: Date.now(), // In real implementation, measure actual search time
            filters: { classLevel, subject, contentType }
          }
        }
      });
    } catch (error) {
      logger.error('Error searching content', {
        controller: 'student-content-mongo',
        query: req.query.query,
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to search content',
        error: error.message
      });
    }
  }

  /**
   * Get AI tutor response for a question
   */
  async getAITutorResponse(req, res) {
    try {
      const { question, context } = req.body;
      const { classLevel, subject, topicId } = context || {};

      if (!question) {
        return res.status(400).json({
          success: false,
          message: 'Question is required'
        });
      }

      // Get relevant context from knowledge base
      let relevantKnowledge = [];
      
      if (topicId) {
        // Get specific topic knowledge
        relevantKnowledge = await models.AIKnowledgeBase.find({ topicId })
          .limit(5)
          .select('knowledgeChunk teachingContext chunkType');
      } else {
        // Search for relevant knowledge based on question content
        try {
          const questionEmbedding = await vectorService.generateEmbedding(question);
          relevantKnowledge = await models.AIKnowledgeBase.find({
            'embeddings.vector': { $exists: true },
            'metadata.classLevel': classLevel ? parseInt(classLevel) : { $exists: true },
            'metadata.subject': subject ? subject : { $exists: true }
          })
          .limit(5)
          .select('knowledgeChunk teachingContext chunkType');
        } catch (vectorError) {
          // Fallback to text search
          relevantKnowledge = await models.AIKnowledgeBase.find({
            knowledgeChunk: { $regex: question.split(' ').slice(0, 3).join('|'), $options: 'i' },
            'metadata.classLevel': classLevel ? parseInt(classLevel) : { $exists: true },
            'metadata.subject': subject ? subject : { $exists: true }
          })
          .limit(5)
          .select('knowledgeChunk teachingContext chunkType');
        }
      }

      // Build context for AI response
      const knowledgeContext = relevantKnowledge
        .map(k => `${k.chunkType}: ${k.knowledgeChunk}`)
        .join('\n\n');

      const tutorPrompt = `
You are an AI tutor helping a Class ${classLevel || 'middle school'} student with ${subject || 'their studies'}. 
Answer their question in a clear, age-appropriate, and encouraging manner.

Student Question: ${question}

Relevant Knowledge Base:
${knowledgeContext}

Guidelines:
1. Provide clear, step-by-step explanations appropriate for the student's level
2. Use simple language and relatable examples
3. Encourage the student and acknowledge their effort in asking
4. If the question is complex, break it down into smaller parts
5. Provide practical tips for remembering key concepts
6. End with an encouraging note and offer to help with follow-up questions

Response should be conversational, supportive, and educational.
`;

      const aiResponse = await openaiService.generateCompletion(tutorPrompt, {
        maxTokens: 1000,
        temperature: 0.7
      });

      // Log the interaction for analytics
      logger.info('AI tutor response generated', {
        controller: 'student-content-mongo',
        questionLength: question.length,
        contextUsed: relevantKnowledge.length > 0,
        classLevel,
        subject
      });

      res.status(200).json({
        success: true,
        data: {
          question,
          response: aiResponse,
          context: {
            classLevel,
            subject,
            topicId,
            knowledgeSourcesUsed: relevantKnowledge.length
          },
          suggestions: {
            followUpQuestions: [
              "Can you explain this with a different example?",
              "What are some common mistakes students make with this?",
              "How can I practice this concept more?"
            ]
          }
        }
      });
    } catch (error) {
      logger.error('Error generating AI tutor response', {
        controller: 'student-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to generate AI tutor response',
        error: error.message
      });
    }
  }

  /**
   * Get personalized study recommendations
   */
  async getStudyRecommendations(req, res) {
    try {
      const { classLevel, subject, currentTopicId } = req.query;

      if (!classLevel || !subject) {
        return res.status(400).json({
          success: false,
          message: 'Class level and subject are required'
        });
      }

      const recommendations = {
        nextTopics: [],
        reviewTopics: [],
        practiceAreas: [],
        studyPlan: null
      };

      // Get current topic details if provided
      let currentTopic = null;
      if (currentTopicId) {
        currentTopic = await models.Topic.findById(currentTopicId)
          .populate('extractedContentId', 'chapterNumber chapterTitle');
      }

      // Get all topics for this class and subject
      const allTopics = await models.Topic.find({
        classLevel: parseInt(classLevel),
        subject: subject
      })
      .populate('extractedContentId', 'chapterNumber chapterTitle')
      .sort({ chapterNumber: 1, topicNumber: 1 });

      // Recommend next topics
      if (currentTopic) {
        const currentIndex = allTopics.findIndex(t => t._id.toString() === currentTopicId);
        if (currentIndex !== -1) {
          recommendations.nextTopics = allTopics
            .slice(currentIndex + 1, currentIndex + 4)
            .map(topic => ({
              id: topic._id,
              title: topic.topicTitle,
              chapter: topic.extractedContentId.chapterTitle,
              difficulty: topic.difficultyLevel,
              estimatedTime: topic.estimatedTimeMinutes,
              reason: 'Logical progression from current topic'
            }));
        }
      } else {
        // Recommend starting topics
        recommendations.nextTopics = allTopics
          .slice(0, 3)
          .map(topic => ({
            id: topic._id,
            title: topic.topicTitle,
            chapter: topic.extractedContentId.chapterTitle,
            difficulty: topic.difficultyLevel,
            estimatedTime: topic.estimatedTimeMinutes,
            reason: 'Recommended starting point'
          }));
      }

      // Recommend practice areas (topics with many practice questions)
      recommendations.practiceAreas = allTopics
        .filter(topic => topic.practiceQuestions && topic.practiceQuestions.length > 0)
        .sort((a, b) => b.practiceQuestions.length - a.practiceQuestions.length)
        .slice(0, 3)
        .map(topic => ({
          id: topic._id,
          title: topic.topicTitle,
          chapter: topic.extractedContentId.chapterTitle,
          practiceQuestions: topic.practiceQuestions.length,
          difficulty: topic.difficultyLevel,
          reason: 'Rich practice opportunities available'
        }));

      // Generate study plan
      const totalTopics = allTopics.length;
      const estimatedTotalHours = allTopics.reduce((sum, topic) => sum + (topic.estimatedTimeMinutes || 0), 0) / 60;
      
      recommendations.studyPlan = {
        totalTopics,
        estimatedTotalHours: Math.round(estimatedTotalHours * 10) / 10,
        recommendedWeeklyHours: Math.max(2, Math.ceil(estimatedTotalHours / 8)), // 8-week plan
        weeklyTopics: Math.ceil(totalTopics / 8),
        difficultyProgression: 'Start with easy topics, gradually progress to harder ones',
        studyTips: [
          'Review previous topics regularly',
          'Practice with examples before attempting questions',
          'Take breaks every 25-30 minutes',
          'Ask questions when concepts are unclear'
        ]
      };

      res.status(200).json({
        success: true,
        data: recommendations
      });
    } catch (error) {
      logger.error('Error getting study recommendations', {
        controller: 'student-content-mongo',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get study recommendations',
        error: error.message
      });
    }
  }

  // Helper methods
  async getPreviousTopic(topic) {
    try {
      const previousTopic = await models.Topic.findOne({
        classLevel: topic.classLevel,
        subject: topic.subject,
        chapterNumber: topic.chapterNumber,
        topicNumber: { $lt: topic.topicNumber }
      })
      .sort({ topicNumber: -1 })
      .select('_id topicTitle topicNumber');

      return previousTopic ? {
        id: previousTopic._id,
        title: previousTopic.topicTitle,
        topicNumber: previousTopic.topicNumber
      } : null;
    } catch (error) {
      return null;
    }
  }

  async getNextTopic(topic) {
    try {
      const nextTopic = await models.Topic.findOne({
        classLevel: topic.classLevel,
        subject: topic.subject,
        chapterNumber: topic.chapterNumber,
        topicNumber: { $gt: topic.topicNumber }
      })
      .sort({ topicNumber: 1 })
      .select('_id topicTitle topicNumber');

      return nextTopic ? {
        id: nextTopic._id,
        title: nextTopic.topicTitle,
        topicNumber: nextTopic.topicNumber
      } : null;
    } catch (error) {
      return null;
    }
  }

  calculateRelevanceScore(query, content) {
    const queryTerms = query.toLowerCase().split(' ');
    const contentLower = content.toLowerCase();
    
    let score = 0;
    let totalTerms = queryTerms.length;

    queryTerms.forEach(term => {
      if (contentLower.includes(term)) {
        score += 1;
      }
    });

    // Normalize score to 0-1 range
    return Math.round((score / totalTerms) * 100) / 100;
  }
}

// Create controller instance and export route handlers
const controller = new StudentContentControllerMongo();

module.exports = {
  getAvailableContent: controller.getAvailableContent.bind(controller),
  getChapters: controller.getChapters.bind(controller),
  getTopics: controller.getTopics.bind(controller),
  getTopicContent: controller.getTopicContent.bind(controller),
  searchContent: controller.searchContent.bind(controller),
  getAITutorResponse: controller.getAITutorResponse.bind(controller),
  getStudyRecommendations: controller.getStudyRecommendations.bind(controller)
};

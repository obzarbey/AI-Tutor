const express = require('express');
const router = express.Router();
const vectorService = require('../services/vectorService');
const { validateQuery, schemas } = require('../utils/validation');
const { asyncHandler } = require('../utils/errorHandler');
const logger = require('../utils/logger');

// Get curriculum overview
router.get('/',
  validateQuery(schemas.curriculumQuery),
  asyncHandler(async (req, res) => {
    const { subject, level, limit, offset } = req.query;

    try {
      // In a real application, you would query a database for curriculum documents
      // For now, we'll provide vector database statistics and mock data
      const stats = await vectorService.getIndexStats();

      const mockCurriculum = {
        documents: [
          {
            id: 'doc-1',
            title: 'Introduction to Algebra',
            subject: 'mathematics',
            level: 'middle',
            description: 'Basic algebraic concepts and operations',
            chunks: 25,
            uploadedAt: '2024-01-15T10:00:00Z',
          },
          {
            id: 'doc-2',
            title: 'World History Overview',
            subject: 'history',
            level: 'high',
            description: 'Comprehensive world history curriculum',
            chunks: 50,
            uploadedAt: '2024-01-16T10:00:00Z',
          },
          {
            id: 'doc-3',
            title: 'Basic Physics Principles',
            subject: 'physics',
            level: 'high',
            description: 'Fundamental physics concepts and laws',
            chunks: 35,
            uploadedAt: '2024-01-17T10:00:00Z',
          },
        ].filter(doc => {
          if (subject && doc.subject !== subject) return false;
          if (level && doc.level !== level) return false;
          return true;
        }),
        pagination: {
          limit,
          offset,
          total: 3,
        },
        vectorDbStats: stats,
      };

      res.json({
        success: true,
        data: mockCurriculum,
      });

    } catch (error) {
      logger.error('Error fetching curriculum:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch curriculum',
        details: error.message,
      });
    }
  })
);

// Get specific curriculum document
router.get('/:documentId',
  asyncHandler(async (req, res) => {
    const { documentId } = req.params;

    try {
      // In a real application, you would fetch the document from a database
      // For now, we'll provide mock data
      const mockDocument = {
        id: documentId,
        title: 'Sample Curriculum Document',
        subject: 'mathematics',
        level: 'middle',
        description: 'A sample curriculum document for demonstration',
        content: 'This is sample curriculum content...',
        metadata: {
          filename: 'sample.pdf',
          pages: 10,
          wordCount: 1500,
          uploadedAt: '2024-01-15T10:00:00Z',
          extractedAt: '2024-01-15T10:05:00Z',
        },
        chunks: 15,
        topics: ['algebra', 'equations', 'variables'],
      };

      res.json({
        success: true,
        data: mockDocument,
      });

    } catch (error) {
      logger.error('Error fetching document:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch document',
        details: error.message,
      });
    }
  })
);

// Search curriculum content
router.get('/search/:query',
  asyncHandler(async (req, res) => {
    const { query } = req.params;
    const { limit = 5, threshold = 0.7 } = req.query;

    if (!query || query.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Search query must be at least 3 characters long',
      });
    }

    try {
      const results = await vectorService.searchSimilar(
        query,
        parseInt(limit),
        parseFloat(threshold)
      );

      const searchResults = {
        query,
        results: results.map(result => ({
          ...result.toJSON(),
          documentId: result.chunk.documentId,
          relevanceScore: result.score,
        })),
        metadata: {
          totalResults: results.length,
          searchTime: Date.now(),
          threshold: parseFloat(threshold),
        },
      };

      res.json({
        success: true,
        data: searchResults,
      });

    } catch (error) {
      logger.error('Error searching curriculum:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to search curriculum',
        details: error.message,
      });
    }
  })
);

// Get curriculum topics/subjects
router.get('/meta/topics',
  asyncHandler(async (req, res) => {
    try {
      // In a real application, this would be dynamically generated from the database
      const topics = {
        subjects: [
          {
            name: 'Mathematics',
            key: 'mathematics',
            topics: ['algebra', 'geometry', 'calculus', 'statistics', 'trigonometry'],
            levels: ['elementary', 'middle', 'high', 'college'],
          },
          {
            name: 'Science',
            key: 'science',
            topics: ['physics', 'chemistry', 'biology', 'earth_science'],
            levels: ['elementary', 'middle', 'high', 'college'],
          },
          {
            name: 'History',
            key: 'history',
            topics: ['world_history', 'american_history', 'ancient_history', 'modern_history'],
            levels: ['middle', 'high', 'college'],
          },
          {
            name: 'Literature',
            key: 'literature',
            topics: ['american_literature', 'world_literature', 'poetry', 'drama'],
            levels: ['middle', 'high', 'college'],
          },
          {
            name: 'Computer Science',
            key: 'computer_science',
            topics: ['programming', 'algorithms', 'data_structures', 'software_engineering'],
            levels: ['high', 'college', 'adult'],
          },
        ],
        levels: [
          { key: 'elementary', name: 'Elementary School', ageRange: '6-11' },
          { key: 'middle', name: 'Middle School', ageRange: '11-14' },
          { key: 'high', name: 'High School', ageRange: '14-18' },
          { key: 'college', name: 'College', ageRange: '18+' },
          { key: 'adult', name: 'Adult Learning', ageRange: '18+' },
        ],
      };

      res.json({
        success: true,
        data: topics,
      });

    } catch (error) {
      logger.error('Error fetching topics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch topics',
        details: error.message,
      });
    }
  })
);

// Get curriculum statistics
router.get('/meta/stats',
  asyncHandler(async (req, res) => {
    try {
      const vectorStats = await vectorService.getIndexStats();

      const stats = {
        totalDocuments: 3, // This would be dynamic in a real app
        totalChunks: vectorStats.vectors || 0,
        subjectsCount: 5,
        levelsCount: 5,
        vectorDatabase: vectorStats,
        lastUpdated: new Date().toISOString(),
      };

      res.json({
        success: true,
        data: stats,
      });

    } catch (error) {
      logger.error('Error fetching curriculum stats:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch curriculum statistics',
        details: error.message,
      });
    }
  })
);

// Suggest related topics
router.get('/suggest/:topic',
  asyncHandler(async (req, res) => {
    const { topic } = req.params;

    try {
      // Search for similar content
      const results = await vectorService.searchSimilar(topic, 10, 0.6);

      // Extract related topics from search results
      const relatedTopics = new Set();
      results.forEach(result => {
        if (result.chunk.metadata.topics) {
          result.chunk.metadata.topics.forEach(t => relatedTopics.add(t));
        }
      });

      // Add some common related topics based on subject
      const topicSuggestions = {
        'algebra': ['equations', 'variables', 'functions', 'polynomials'],
        'geometry': ['shapes', 'angles', 'area', 'volume', 'proofs'],
        'physics': ['motion', 'energy', 'forces', 'waves', 'electricity'],
        'chemistry': ['atoms', 'molecules', 'reactions', 'periodic_table'],
        'biology': ['cells', 'genetics', 'evolution', 'ecology'],
        'history': ['timeline', 'civilizations', 'wars', 'culture', 'politics'],
      };

      const suggestions = Array.from(relatedTopics).slice(0, 8);
      
      // Add predefined suggestions if available
      const lowerTopic = topic.toLowerCase();
      Object.keys(topicSuggestions).forEach(key => {
        if (lowerTopic.includes(key)) {
          suggestions.push(...topicSuggestions[key]);
        }
      });

      // Remove duplicates and limit
      const uniqueSuggestions = [...new Set(suggestions)].slice(0, 10);

      res.json({
        success: true,
        data: {
          topic,
          suggestions: uniqueSuggestions,
          basedOnResults: results.length,
        },
      });

    } catch (error) {
      logger.error('Error generating topic suggestions:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate topic suggestions',
        details: error.message,
      });
    }
  })
);

module.exports = router;

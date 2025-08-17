const { models } = require('../../admin/models');
const logger = require('../../utils/logger');

class StudentContentController {
  /**
   * Get available subjects for a class level
   */
  async getAvailableSubjects(req, res) {
    try {
      const { classLevel } = req.params;

      const subjects = await models.PDFDocument.findAll({
        where: {
          class_level: parseInt(classLevel),
          processing_status: 'completed',
          validation_status: 'approved'
        },
        attributes: ['subject', 'curriculum_board'],
        group: ['subject', 'curriculum_board'],
        raw: true
      });

      const groupedSubjects = subjects.reduce((acc, item) => {
        const board = item.curriculum_board;
        if (!acc[board]) {
          acc[board] = [];
        }
        if (!acc[board].includes(item.subject)) {
          acc[board].push(item.subject);
        }
        return acc;
      }, {});

      res.status(200).json({
        success: true,
        data: {
          classLevel: parseInt(classLevel),
          subjects: groupedSubjects
        }
      });
    } catch (error) {
      logger.error('Error getting available subjects', {
        controller: 'student-content',
        action: 'get_available_subjects',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get available subjects',
        error: error.message
      });
    }
  }

  /**
   * Get chapters for a specific subject and class
   */
  async getChapters(req, res) {
    try {
      const { classLevel, subject } = req.params;
      const { curriculumBoard = 'NCERT' } = req.query;

      const chapters = await models.ExtractedContent.findAll({
        include: [{
          model: models.PDFDocument,
          as: 'pdfDocument',
          where: {
            class_level: parseInt(classLevel),
            subject: subject,
            curriculum_board: curriculumBoard,
            processing_status: 'completed',
            validation_status: 'approved'
          },
          attributes: ['id', 'original_name', 'curriculum_board']
        }],
        attributes: [
          'id', 'chapter_number', 'chapter_title', 'difficulty_level', 
          'estimated_time_minutes', 'page_start', 'page_end'
        ],
        order: [['chapter_number', 'ASC']]
      });

      const formattedChapters = chapters.map(chapter => ({
        id: chapter.id,
        chapterNumber: chapter.chapter_number,
        chapterTitle: chapter.chapter_title,
        difficultyLevel: chapter.difficulty_level,
        estimatedTimeMinutes: chapter.estimated_time_minutes,
        pageRange: `${chapter.page_start}-${chapter.page_end}`,
        source: chapter.pdfDocument.original_name
      }));

      res.status(200).json({
        success: true,
        data: {
          classLevel: parseInt(classLevel),
          subject: subject,
          curriculumBoard: curriculumBoard,
          totalChapters: formattedChapters.length,
          chapters: formattedChapters
        }
      });
    } catch (error) {
      logger.error('Error getting chapters', {
        controller: 'student-content',
        action: 'get_chapters',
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
      const { chapterId } = req.params;

      const topics = await models.Topic.findAll({
        where: {
          extracted_content_id: parseInt(chapterId)
        },
        include: [{
          model: models.ContentValidation,
          as: 'validations',
          where: {
            validation_status: 'approved'
          },
          required: true,
          order: [['created_at', 'DESC']],
          limit: 1
        }],
        attributes: [
          'id', 'topic_number', 'topic_title', 'difficulty_level',
          'estimated_time_minutes', 'learning_objectives', 'key_concepts'
        ],
        order: [['topic_number', 'ASC']]
      });

      const formattedTopics = topics.map(topic => ({
        id: topic.id,
        topicNumber: topic.topic_number,
        topicTitle: topic.topic_title,
        difficultyLevel: topic.difficulty_level,
        estimatedTimeMinutes: topic.estimated_time_minutes,
        learningObjectives: topic.learning_objectives,
        keyConcepts: topic.key_concepts,
        qualityScore: topic.validations[0]?.overall_score || 0
      }));

      // Get chapter information
      const chapterInfo = await models.ExtractedContent.findByPk(parseInt(chapterId), {
        attributes: ['chapter_number', 'chapter_title'],
        include: [{
          model: models.PDFDocument,
          as: 'pdfDocument',
          attributes: ['class_level', 'subject', 'curriculum_board']
        }]
      });

      res.status(200).json({
        success: true,
        data: {
          chapter: {
            id: parseInt(chapterId),
            chapterNumber: chapterInfo.chapter_number,
            chapterTitle: chapterInfo.chapter_title,
            classLevel: chapterInfo.pdfDocument.class_level,
            subject: chapterInfo.pdfDocument.subject,
            curriculumBoard: chapterInfo.pdfDocument.curriculum_board
          },
          totalTopics: formattedTopics.length,
          topics: formattedTopics
        }
      });
    } catch (error) {
      logger.error('Error getting topics', {
        controller: 'student-content',
        action: 'get_topics',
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

      const topic = await models.Topic.findByPk(parseInt(topicId), {
        include: [
          {
            model: models.ContentValidation,
            as: 'validations',
            where: {
              validation_status: 'approved'
            },
            required: true,
            order: [['created_at', 'DESC']],
            limit: 1
          },
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            attributes: ['chapter_number', 'chapter_title'],
            include: [{
              model: models.PDFDocument,
              as: 'pdfDocument',
              attributes: ['class_level', 'subject', 'curriculum_board', 'original_name']
            }]
          }
        ]
      });

      if (!topic) {
        return res.status(404).json({
          success: false,
          message: 'Topic not found or not approved for learning'
        });
      }

      const topicContent = {
        id: topic.id,
        topicNumber: topic.topic_number,
        topicTitle: topic.topic_title,
        content: topic.topic_content,
        learningObjectives: topic.learning_objectives,
        keyConcepts: topic.key_concepts,
        examples: topic.examples,
        practiceQuestions: topic.practice_questions,
        commonMistakes: topic.common_mistakes,
        difficultyLevel: topic.difficulty_level,
        estimatedTimeMinutes: topic.estimated_time_minutes,
        prerequisites: topic.prerequisites,
        teachingNotes: topic.teaching_notes,
        pageReferences: topic.page_references,
        chapter: {
          number: topic.extractedContent.chapter_number,
          title: topic.extractedContent.chapter_title
        },
        source: {
          classLevel: topic.extractedContent.pdfDocument.class_level,
          subject: topic.extractedContent.pdfDocument.subject,
          curriculumBoard: topic.extractedContent.pdfDocument.curriculum_board,
          textbook: topic.extractedContent.pdfDocument.original_name
        },
        qualityMetrics: {
          overallScore: topic.validations[0].overall_score,
          accuracyScore: topic.validations[0].accuracy_score,
          pedagogicalScore: topic.validations[0].pedagogical_score,
          ageAppropriatenessScore: topic.validations[0].age_appropriateness_score,
          languageScore: topic.validations[0].language_score,
          completenessScore: topic.validations[0].completeness_score
        }
      };

      res.status(200).json({
        success: true,
        data: topicContent
      });
    } catch (error) {
      logger.error('Error getting topic content', {
        controller: 'student-content',
        action: 'get_topic_content',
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
   * Search topics across subjects and classes
   */
  async searchTopics(req, res) {
    try {
      const { 
        query, 
        classLevel, 
        subject, 
        difficulty,
        page = 1,
        limit = 20
      } = req.query;

      if (!query || query.trim().length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Search query must be at least 2 characters long'
        });
      }

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const whereClause = {};
      const documentWhereClause = {
        processing_status: 'completed',
        validation_status: 'approved'
      };

      // Build search conditions
      if (classLevel) documentWhereClause.class_level = parseInt(classLevel);
      if (subject) documentWhereClause.subject = subject;
      if (difficulty) whereClause.difficulty_level = difficulty;

      // Search in topic titles and content
      whereClause[models.Sequelize.Op.or] = [
        {
          topic_title: {
            [models.Sequelize.Op.iLike]: `%${query}%`
          }
        },
        {
          topic_content: {
            [models.Sequelize.Op.iLike]: `%${query}%`
          }
        },
        {
          key_concepts: {
            [models.Sequelize.Op.contains]: [query]
          }
        }
      ];

      const { count, rows: topics } = await models.Topic.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: models.ContentValidation,
            as: 'validations',
            where: {
              validation_status: 'approved'
            },
            required: true,
            order: [['created_at', 'DESC']],
            limit: 1
          },
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            attributes: ['chapter_number', 'chapter_title'],
            include: [{
              model: models.PDFDocument,
              as: 'pdfDocument',
              where: documentWhereClause,
              attributes: ['class_level', 'subject', 'curriculum_board']
            }]
          }
        ],
        limit: parseInt(limit),
        offset: offset,
        order: [
          [models.Sequelize.literal('validations.overall_score'), 'DESC'],
          ['topic_number', 'ASC']
        ]
      });

      const searchResults = topics.map(topic => ({
        id: topic.id,
        topicNumber: topic.topic_number,
        topicTitle: topic.topic_title,
        chapterTitle: topic.extractedContent.chapter_title,
        difficultyLevel: topic.difficulty_level,
        estimatedTimeMinutes: topic.estimated_time_minutes,
        keyConcepts: topic.key_concepts.slice(0, 3), // Show first 3 concepts
        classLevel: topic.extractedContent.pdfDocument.class_level,
        subject: topic.extractedContent.pdfDocument.subject,
        curriculumBoard: topic.extractedContent.pdfDocument.curriculum_board,
        qualityScore: topic.validations[0].overall_score,
        relevanceScore: this.calculateRelevanceScore(query, topic)
      }));

      const totalPages = Math.ceil(count / parseInt(limit));

      res.status(200).json({
        success: true,
        data: {
          query: query,
          totalResults: count,
          results: searchResults,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            hasNextPage: parseInt(page) < totalPages,
            hasPrevPage: parseInt(page) > 1
          },
          filters: {
            classLevel: classLevel ? parseInt(classLevel) : null,
            subject: subject || null,
            difficulty: difficulty || null
          }
        }
      });
    } catch (error) {
      logger.error('Error searching topics', {
        controller: 'student-content',
        action: 'search_topics',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to search topics',
        error: error.message
      });
    }
  }

  /**
   * Get AI knowledge base for topic
   */
  async getTopicKnowledge(req, res) {
    try {
      const { topicId } = req.params;

      const knowledgeEntries = await models.AIKnowledgeBase.findAll({
        where: {
          topic_id: parseInt(topicId)
        },
        attributes: [
          'id', 'knowledge_chunk', 'chunk_type', 'confidence_score', 'teaching_context'
        ],
        order: [['confidence_score', 'DESC']]
      });

      if (knowledgeEntries.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'No knowledge base entries found for this topic'
        });
      }

      const knowledgeBase = {
        topicId: parseInt(topicId),
        totalEntries: knowledgeEntries.length,
        knowledgeChunks: knowledgeEntries.map(entry => ({
          id: entry.id,
          content: entry.knowledge_chunk,
          type: entry.chunk_type,
          confidenceScore: entry.confidence_score,
          context: entry.teaching_context
        }))
      };

      res.status(200).json({
        success: true,
        data: knowledgeBase
      });
    } catch (error) {
      logger.error('Error getting topic knowledge', {
        controller: 'student-content',
        action: 'get_topic_knowledge',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get topic knowledge',
        error: error.message
      });
    }
  }

  /**
   * Get learning path recommendations
   */
  async getLearningPath(req, res) {
    try {
      const { classLevel, subject } = req.params;
      const { startChapter, targetChapter } = req.query;

      const topics = await models.Topic.findAll({
        include: [
          {
            model: models.ContentValidation,
            as: 'validations',
            where: {
              validation_status: 'approved'
            },
            required: true
          },
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            include: [{
              model: models.PDFDocument,
              as: 'pdfDocument',
              where: {
                class_level: parseInt(classLevel),
                subject: subject,
                processing_status: 'completed',
                validation_status: 'approved'
              }
            }]
          }
        ],
        order: [
          ['extractedContent', 'chapter_number', 'ASC'],
          ['topic_number', 'ASC']
        ]
      });

      // Filter topics based on chapter range if specified
      let filteredTopics = topics;
      if (startChapter && targetChapter) {
        filteredTopics = topics.filter(topic => {
          const chapterNum = topic.extractedContent.chapter_number;
          return chapterNum >= parseInt(startChapter) && chapterNum <= parseInt(targetChapter);
        });
      }

      const learningPath = filteredTopics.map((topic, index) => ({
        step: index + 1,
        topicId: topic.id,
        topicTitle: topic.topic_title,
        chapterNumber: topic.extractedContent.chapter_number,
        chapterTitle: topic.extractedContent.chapter_title,
        difficultyLevel: topic.difficulty_level,
        estimatedTimeMinutes: topic.estimated_time_minutes,
        prerequisites: topic.prerequisites,
        learningObjectives: topic.learning_objectives,
        qualityScore: topic.validations[0].overall_score
      }));

      const totalEstimatedTime = learningPath.reduce(
        (sum, topic) => sum + topic.estimatedTimeMinutes, 0
      );

      res.status(200).json({
        success: true,
        data: {
          classLevel: parseInt(classLevel),
          subject: subject,
          pathInfo: {
            totalTopics: learningPath.length,
            totalEstimatedHours: Math.round(totalEstimatedTime / 60 * 10) / 10,
            difficultyDistribution: this.calculateDifficultyDistribution(learningPath),
            averageQualityScore: Math.round(
              learningPath.reduce((sum, topic) => sum + topic.qualityScore, 0) / learningPath.length
            )
          },
          learningPath: learningPath
        }
      });
    } catch (error) {
      logger.error('Error getting learning path', {
        controller: 'student-content',
        action: 'get_learning_path',
        error: error.message
      });

      res.status(500).json({
        success: false,
        message: 'Failed to get learning path',
        error: error.message
      });
    }
  }

  /**
   * Calculate relevance score for search results
   */
  calculateRelevanceScore(query, topic) {
    let score = 0;
    const queryLower = query.toLowerCase();
    
    // Title match (highest weight)
    if (topic.topic_title.toLowerCase().includes(queryLower)) {
      score += 50;
    }
    
    // Key concepts match
    const conceptMatches = topic.key_concepts.filter(concept => 
      concept.toLowerCase().includes(queryLower)
    ).length;
    score += conceptMatches * 20;
    
    // Content match (lower weight)
    if (topic.topic_content && topic.topic_content.toLowerCase().includes(queryLower)) {
      score += 10;
    }
    
    return Math.min(score, 100);
  }

  /**
   * Calculate difficulty distribution for learning path
   */
  calculateDifficultyDistribution(topics) {
    const distribution = { easy: 0, medium: 0, hard: 0 };
    
    topics.forEach(topic => {
      if (distribution.hasOwnProperty(topic.difficultyLevel)) {
        distribution[topic.difficultyLevel]++;
      }
    });
    
    return distribution;
  }
}

module.exports = new StudentContentController();

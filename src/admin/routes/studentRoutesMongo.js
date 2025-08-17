const express = require('express');
const router = express.Router();
const studentContentController = require('../controllers/StudentContentControllerMongo');

// Student Learning Platform Routes (MongoDB)

/**
 * @route   GET /api/student/mongo/content/available
 * @desc    Get available subjects and classes
 * @access  Student
 */
router.get('/content/available', 
  studentContentController.getAvailableContent
);

/**
 * @route   GET /api/student/mongo/content/:classLevel/:subject/chapters
 * @desc    Get chapters for a specific class and subject
 * @access  Student
 */
router.get('/content/:classLevel/:subject/chapters', 
  studentContentController.getChapters
);

/**
 * @route   GET /api/student/mongo/content/:classLevel/:subject/chapters/:chapterNumber/topics
 * @desc    Get topics for a specific chapter
 * @access  Student
 * @query   difficulty, sortBy
 */
router.get('/content/:classLevel/:subject/chapters/:chapterNumber/topics', 
  studentContentController.getTopics
);

/**
 * @route   GET /api/student/mongo/topics/:topicId
 * @desc    Get detailed topic content for learning
 * @access  Student
 */
router.get('/topics/:topicId', 
  studentContentController.getTopicContent
);

/**
 * @route   GET /api/student/mongo/search
 * @desc    Search content across all available materials
 * @access  Student
 * @query   query, classLevel, subject, contentType, limit
 */
router.get('/search', 
  studentContentController.searchContent
);

/**
 * @route   POST /api/student/mongo/tutor/ask
 * @desc    Get AI tutor response for a student question
 * @access  Student
 * @body    { question, context: { classLevel, subject, topicId } }
 */
router.post('/tutor/ask', 
  studentContentController.getAITutorResponse
);

/**
 * @route   GET /api/student/mongo/recommendations/study
 * @desc    Get personalized study recommendations
 * @access  Student
 * @query   classLevel, subject, currentTopicId
 */
router.get('/recommendations/study', 
  studentContentController.getStudyRecommendations
);

module.exports = router;

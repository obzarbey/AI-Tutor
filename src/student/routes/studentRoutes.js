const express = require('express');
const studentContentController = require('../controllers/ContentController');

const router = express.Router();

// Content Discovery Routes
router.get('/subjects/:classLevel', 
  studentContentController.getAvailableSubjects.bind(studentContentController)
);

router.get('/chapters/:classLevel/:subject', 
  studentContentController.getChapters.bind(studentContentController)
);

router.get('/topics/chapter/:chapterId', 
  studentContentController.getTopics.bind(studentContentController)
);

// Learning Content Routes
router.get('/topic/:topicId', 
  studentContentController.getTopicContent.bind(studentContentController)
);

router.get('/topic/:topicId/knowledge', 
  studentContentController.getTopicKnowledge.bind(studentContentController)
);

// Search and Discovery
router.get('/search/topics', 
  studentContentController.searchTopics.bind(studentContentController)
);

// Learning Path
router.get('/learning-path/:classLevel/:subject', 
  studentContentController.getLearningPath.bind(studentContentController)
);

module.exports = router;

const express = require('express');
const router = express.Router();
const openaiService = require('../services/openaiService');
const elevenlabsService = require('../services/elevenlabsService');
const vectorService = require('../services/vectorService');
const { TutorResponse } = require('../models');
const { validate, schemas } = require('../utils/validation');
const { asyncHandler } = require('../utils/errorHandler');
const logger = require('../utils/logger');

// Generate explanation with TTS
router.post('/explain', 
  validate(schemas.tutorRequest),
  asyncHandler(async (req, res) => {
    const { topic, level, format, context, curriculumId } = req.body;
    
    logger.info('Generating explanation', { topic, level, format });

    try {
      let explanation;
      let relevantChunks = [];

      // If curriculum context is requested, search for relevant content
      if (curriculumId || context) {
        relevantChunks = await vectorService.searchSimilar(topic, 3, 0.7);
        
        if (relevantChunks.length > 0) {
          explanation = await openaiService.enhanceExplanationWithRAG(
            topic, 
            relevantChunks, 
            level, 
            format
          );
        } else {
          explanation = await openaiService.generateExplanation(
            topic, 
            context, 
            level, 
            format
          );
        }
      } else {
        explanation = await openaiService.generateExplanation(
          topic, 
          context, 
          level, 
          format
        );
      }

      // Generate speech with timestamps
      const speechData = await elevenlabsService.generateSpeechWithTimestamps(explanation);
      
      // Create tutor response
      const tutorResponse = new TutorResponse({
        text: explanation,
        audioUrl: `data:audio/mpeg;base64,${speechData.audioBase64}`,
        timestamps: speechData.timestamps,
        metadata: {
          topic,
          level,
          format,
          duration: speechData.duration,
          relevantChunks: relevantChunks.length,
          model: 'gpt-4',
          voice: 'elevenlabs',
        },
      });

      res.json({
        success: true,
        data: tutorResponse.toJSON(),
      });

    } catch (error) {
      logger.error('Error generating explanation:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate explanation',
        details: error.message,
      });
    }
  })
);

// Generate speech only (for existing text)
router.post('/speak',
  asyncHandler(async (req, res) => {
    const { text, voiceId } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Text is required',
      });
    }

    if (text.length > 5000) {
      return res.status(400).json({
        success: false,
        error: 'Text too long (max 5000 characters)',
      });
    }

    try {
      const speechData = await elevenlabsService.generateSpeechWithTimestamps(text, voiceId);

      res.json({
        success: true,
        data: {
          audioUrl: `data:audio/mpeg;base64,${speechData.audioBase64}`,
          timestamps: speechData.timestamps,
          duration: speechData.duration,
        },
      });

    } catch (error) {
      logger.error('Error generating speech:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate speech',
        details: error.message,
      });
    }
  })
);

// Get available voices
router.get('/voices',
  asyncHandler(async (req, res) => {
    try {
      const voices = await elevenlabsService.getAvailableVoices();

      res.json({
        success: true,
        data: voices,
      });

    } catch (error) {
      logger.error('Error fetching voices:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch voices',
        details: error.message,
      });
    }
  })
);

// Search curriculum content
router.get('/search',
  validate(schemas.searchQuery),
  asyncHandler(async (req, res) => {
    const { query, limit, threshold } = req.query;

    try {
      const results = await vectorService.searchSimilar(query, limit, threshold);

      res.json({
        success: true,
        data: {
          query,
          results: results.map(result => result.toJSON()),
          count: results.length,
        },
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

// Interactive Q&A session
router.post('/chat',
  asyncHandler(async (req, res) => {
    const { message, sessionId, context = [] } = req.body;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Message is required',
      });
    }

    try {
      // Search for relevant curriculum content
      const relevantChunks = await vectorService.searchSimilar(message, 2, 0.7);
      
      // Generate contextual response
      let response;
      if (relevantChunks.length > 0) {
        response = await openaiService.enhanceExplanationWithRAG(
          message,
          relevantChunks,
          'middle',
          'explanation'
        );
      } else {
        response = await openaiService.generateExplanation(
          message,
          '',
          'middle',
          'explanation'
        );
      }

      // Generate speech
      const speechData = await elevenlabsService.generateSpeechWithTimestamps(response);

      res.json({
        success: true,
        data: {
          sessionId: sessionId || Date.now().toString(),
          message: response,
          audioUrl: `data:audio/mpeg;base64,${speechData.audioBase64}`,
          timestamps: speechData.timestamps,
          duration: speechData.duration,
          relevantSources: relevantChunks.length,
        },
      });

    } catch (error) {
      logger.error('Error in chat session:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process chat message',
        details: error.message,
      });
    }
  })
);

// Health check for tutor service
router.get('/health',
  asyncHandler(async (req, res) => {
    const health = {
      openai: !!process.env.OPENAI_API_KEY,
      elevenlabs: !!process.env.ELEVENLABS_API_KEY,
      vectorDb: await vectorService.getIndexStats(),
    };

    res.json({
      success: true,
      data: health,
    });
  })
);

module.exports = router;

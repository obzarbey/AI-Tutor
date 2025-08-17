const fs = require('fs').promises;
const path = require('path');
const pdf = require('pdf-parse');
const { models } = require('../models');
const logger = require('../../utils/logger');
const openaiService = require('../../services/openaiService');
const vectorService = require('../../services/vectorService');

class AdminPDFProcessingService {
  constructor() {
    this.uploadDirectory = process.env.UPLOAD_DIR || path.join(__dirname, '../../../uploads');
    this.ensureUploadDirectory();
  }

  async ensureUploadDirectory() {
    try {
      await fs.access(this.uploadDirectory);
    } catch {
      await fs.mkdir(this.uploadDirectory, { recursive: true });
    }
  }

  /**
   * Upload and register PDF document
   */
  async uploadPDFDocument(fileBuffer, filename, metadata) {
    try {
      const { classLevel, subject, curriculumBoard = 'NCERT' } = metadata;
      
      // Generate unique filename
      const timestamp = Date.now();
      const safeFilename = `${timestamp}_${filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const filePath = path.join(this.uploadDirectory, safeFilename);
      
      // Save file
      await fs.writeFile(filePath, fileBuffer);
      
      // Get file stats
      const stats = await fs.stat(filePath);
      
      // Create database record
      const pdfDocument = await models.PDFDocument.create({
        filename: safeFilename,
        original_name: filename,
        file_path: filePath,
        file_size: stats.size,
        class_level: classLevel,
        subject: subject,
        curriculum_board: curriculumBoard,
        processing_status: 'uploaded',
        processing_log: [{
          timestamp: new Date(),
          action: 'uploaded',
          message: 'PDF document uploaded successfully'
        }]
      });

      logger.info(`PDF uploaded: ${filename} for Class ${classLevel} ${subject}`, {
        service: 'admin-pdf-processing',
        documentId: pdfDocument.id
      });

      return pdfDocument;
    } catch (error) {
      logger.error('Error uploading PDF document', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Process PDF document through the complete pipeline
   */
  async processPDFDocument(documentId) {
    try {
      const document = await models.PDFDocument.findByPk(documentId);
      if (!document) {
        throw new Error('PDF document not found');
      }

      await this.updateProcessingStatus(documentId, 'processing', 'Starting PDF processing pipeline');

      // Step 1: Extract text content
      const extractedText = await this.extractTextFromPDF(document.file_path);
      await this.updateProcessingLog(documentId, 'text_extraction', 'Text extraction completed');

      // Step 2: AI content analysis and chapter identification
      const contentAnalysis = await this.analyzeContent(extractedText, document);
      await this.updateProcessingStatus(documentId, 'analyzing', 'Content analysis completed');

      // Step 3: Extract and structure content
      const structuredContent = await this.extractStructuredContent(contentAnalysis, document);
      await this.updateProcessingStatus(documentId, 'extracting', 'Content extraction completed');

      // Step 4: Generate topics and learning objectives
      const topics = await this.generateTopics(structuredContent, document);
      await this.updateProcessingStatus(documentId, 'generating_topics', 'Topic generation completed');

      // Step 5: Create AI knowledge base entries
      await this.createKnowledgeBaseEntries(topics, document);
      await this.updateProcessingStatus(documentId, 'training_ai', 'AI knowledge base updated');

      // Step 6: Calculate confidence scores
      const confidenceScore = await this.calculateOverallConfidenceScore(documentId);
      
      // Complete processing
      await document.update({
        processing_status: 'completed',
        ai_confidence_score: confidenceScore,
        processed_at: new Date(),
        chapters_extracted: structuredContent.chapters.length,
        topics_generated: topics.length
      });

      logger.info(`PDF processing completed for document ${documentId}`, {
        service: 'admin-pdf-processing',
        documentId,
        confidenceScore
      });

      return document;
    } catch (error) {
      await this.updateProcessingStatus(documentId, 'failed', `Processing failed: ${error.message}`);
      logger.error('Error processing PDF document', {
        service: 'admin-pdf-processing',
        documentId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Extract text from PDF file
   */
  async extractTextFromPDF(filePath) {
    try {
      const dataBuffer = await fs.readFile(filePath);
      const pdfData = await pdf(dataBuffer);
      
      return {
        text: pdfData.text,
        totalPages: pdfData.numpages,
        metadata: pdfData.metadata
      };
    } catch (error) {
      logger.error('Error extracting text from PDF', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * AI-powered content analysis
   */
  async analyzeContent(extractedText, document) {
    try {
      const analysisPrompt = `
System: You are an educational content processor. Analyze the uploaded textbook PDF and extract structured learning content.

PDF Content: ${extractedText.text.substring(0, 15000)}...
Class Level: ${document.class_level}
Subject: ${document.subject}
Curriculum Board: ${document.curriculum_board}

Tasks:
1. Identify all chapters and their boundaries
2. Break each chapter into 4-8 logical topics
3. Extract key concepts, definitions, and examples
4. Identify visual elements (diagrams, charts, tables)
5. Create learning objectives for each topic
6. Assess difficulty level appropriate for Class ${document.class_level}
7. Estimate learning time for each topic

Output Format (JSON):
{
  "document_analysis": {
    "total_chapters": number,
    "estimated_topics": number,
    "content_quality": "high|medium|low",
    "curriculum_alignment": "excellent|good|fair|poor"
  },
  "chapters": [
    {
      "number": 1,
      "title": "Chapter Name",
      "page_range": "1-15",
      "content_summary": "Brief summary of chapter content",
      "key_topics": ["Topic 1", "Topic 2", "Topic 3"],
      "difficulty_level": "easy|medium|hard",
      "estimated_duration_hours": 2.5
    }
  ],
  "content_structure": {
    "has_exercises": boolean,
    "has_examples": boolean,
    "has_diagrams": boolean,
    "has_formulas": boolean,
    "assessment_questions": boolean
  }
}

Guidelines:
- Extract content exactly as presented in textbook
- Maintain academic accuracy and terminology  
- Preserve mathematical formulas and scientific terms
- Note any visual aids that accompany text
- Focus on curriculum-aligned learning objectives
`;

      const response = await openaiService.generateCompletion(analysisPrompt, {
        maxTokens: 4000,
        temperature: 0.3
      });

      return JSON.parse(response);
    } catch (error) {
      logger.error('Error in AI content analysis', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Extract structured content based on AI analysis
   */
  async extractStructuredContent(analysis, document) {
    try {
      const structuredContent = {
        chapters: [],
        totalTopics: 0
      };

      for (const chapter of analysis.chapters) {
        const extractedChapter = await models.ExtractedContent.create({
          pdf_document_id: document.id,
          chapter_number: chapter.number,
          chapter_title: chapter.title,
          page_start: parseInt(chapter.page_range.split('-')[0]),
          page_end: parseInt(chapter.page_range.split('-')[1]),
          content_type: 'chapter_heading',
          raw_content: chapter.content_summary,
          processed_content: chapter.content_summary,
          learning_objectives: chapter.key_topics,
          difficulty_level: chapter.difficulty_level,
          estimated_time_minutes: Math.round(chapter.estimated_duration_hours * 60),
          confidence_score: 0.85
        });

        structuredContent.chapters.push(extractedChapter);
        structuredContent.totalTopics += chapter.key_topics.length;
      }

      return structuredContent;
    } catch (error) {
      logger.error('Error extracting structured content', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Generate detailed topics for each chapter
   */
  async generateTopics(structuredContent, document) {
    try {
      const topics = [];

      for (const chapter of structuredContent.chapters) {
        const topicGenerationPrompt = `
System: Generate detailed learning topics for this chapter from Class ${document.class_level} ${document.subject} textbook.

Chapter: ${chapter.chapter_title}
Chapter Summary: ${chapter.processed_content}
Key Topics: ${JSON.stringify(chapter.learning_objectives)}

For each topic, provide:
1. Detailed content explanation
2. Learning objectives
3. Key concepts
4. Examples from textbook
5. Practice questions
6. Common student mistakes to avoid

Output Format (JSON):
{
  "topics": [
    {
      "number": 1,
      "title": "Topic Title",
      "content": "Detailed explanation of the topic",
      "learning_objectives": ["Objective 1", "Objective 2"],
      "key_concepts": ["Concept 1", "Concept 2"],
      "examples": ["Example 1 from textbook"],
      "practice_questions": ["Question 1", "Question 2"],
      "common_mistakes": ["Mistake 1", "Mistake 2"],
      "difficulty": "easy|medium|hard",
      "time_minutes": 25,
      "prerequisites": ["Previous topic knowledge"],
      "teaching_notes": "Notes for effective teaching"
    }
  ]
}
`;

        const response = await openaiService.generateCompletion(topicGenerationPrompt, {
          maxTokens: 3000,
          temperature: 0.4
        });

        const topicData = JSON.parse(response);

        for (const topicInfo of topicData.topics) {
          const topic = await models.Topic.create({
            extracted_content_id: chapter.id,
            class_level: document.class_level,
            subject: document.subject,
            chapter_number: chapter.chapter_number,
            chapter_title: chapter.chapter_title,
            topic_number: topicInfo.number,
            topic_title: topicInfo.title,
            topic_content: topicInfo.content,
            learning_objectives: topicInfo.learning_objectives,
            key_concepts: topicInfo.key_concepts,
            examples: topicInfo.examples,
            practice_questions: topicInfo.practice_questions,
            difficulty_level: topicInfo.difficulty,
            estimated_time_minutes: topicInfo.time_minutes,
            page_references: `${chapter.page_start}-${chapter.page_end}`,
            prerequisites: topicInfo.prerequisites,
            teaching_notes: topicInfo.teaching_notes,
            common_mistakes: topicInfo.common_mistakes
          });

          topics.push(topic);
        }
      }

      return topics;
    } catch (error) {
      logger.error('Error generating topics', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Create AI knowledge base entries
   */
  async createKnowledgeBaseEntries(topics, document) {
    try {
      for (const topic of topics) {
        // Create knowledge chunks for different aspects of the topic
        const knowledgeChunks = [
          {
            type: 'concept_explanation',
            content: topic.topic_content,
            context: `Class ${document.class_level} ${document.subject} - ${topic.chapter_title}: ${topic.topic_title}`
          },
          {
            type: 'example',
            content: JSON.stringify(topic.examples),
            context: `Examples for ${topic.topic_title}`
          },
          {
            type: 'definition',
            content: JSON.stringify(topic.key_concepts),
            context: `Key concepts for ${topic.topic_title}`
          }
        ];

        for (const chunk of knowledgeChunks) {
          // Generate embeddings for vector search
          const embeddings = await vectorService.generateEmbedding(chunk.content);
          
          await models.AIKnowledgeBase.create({
            topic_id: topic.id,
            knowledge_chunk: chunk.content,
            chunk_type: chunk.type,
            embeddings: embeddings,
            confidence_score: 0.9,
            teaching_context: chunk.context
          });
        }
      }

      logger.info(`Created knowledge base entries for ${topics.length} topics`, {
        service: 'admin-pdf-processing',
        documentId: document.id
      });
    } catch (error) {
      logger.error('Error creating knowledge base entries', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Calculate overall confidence score
   */
  async calculateOverallConfidenceScore(documentId) {
    try {
      const topics = await models.Topic.findAll({
        include: [{
          model: models.ExtractedContent,
          as: 'extractedContent',
          where: { pdf_document_id: documentId }
        }]
      });

      if (topics.length === 0) return 0;

      const knowledgeEntries = await models.AIKnowledgeBase.findAll({
        include: [{
          model: models.Topic,
          as: 'topic',
          include: [{
            model: models.ExtractedContent,
            as: 'extractedContent',
            where: { pdf_document_id: documentId }
          }]
        }]
      });

      const avgConfidence = knowledgeEntries.reduce((sum, entry) => sum + entry.confidence_score, 0) / knowledgeEntries.length;
      return Math.round(avgConfidence * 100) / 100;
    } catch (error) {
      logger.error('Error calculating confidence score', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      return 0.5;
    }
  }

  /**
   * Update processing status
   */
  async updateProcessingStatus(documentId, status, message) {
    try {
      const document = await models.PDFDocument.findByPk(documentId);
      const currentLog = document.processing_log || [];
      
      currentLog.push({
        timestamp: new Date(),
        action: status,
        message: message
      });

      await document.update({
        processing_status: status,
        processing_log: currentLog
      });
    } catch (error) {
      logger.error('Error updating processing status', {
        service: 'admin-pdf-processing',
        error: error.message
      });
    }
  }

  /**
   * Update processing log
   */
  async updateProcessingLog(documentId, action, message) {
    try {
      const document = await models.PDFDocument.findByPk(documentId);
      const currentLog = document.processing_log || [];
      
      currentLog.push({
        timestamp: new Date(),
        action: action,
        message: message
      });

      await document.update({
        processing_log: currentLog
      });
    } catch (error) {
      logger.error('Error updating processing log', {
        service: 'admin-pdf-processing',
        error: error.message
      });
    }
  }

  /**
   * Get processing status
   */
  async getProcessingStatus(documentId) {
    try {
      const document = await models.PDFDocument.findByPk(documentId, {
        include: [
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            include: [{
              model: models.Topic,
              as: 'topics'
            }]
          }
        ]
      });

      return {
        id: document.id,
        filename: document.original_name,
        status: document.processing_status,
        progress: this.calculateProgress(document),
        confidenceScore: document.ai_confidence_score,
        chaptersExtracted: document.chapters_extracted,
        topicsGenerated: document.topics_generated,
        log: document.processing_log
      };
    } catch (error) {
      logger.error('Error getting processing status', {
        service: 'admin-pdf-processing',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Calculate processing progress percentage
   */
  calculateProgress(document) {
    const statusSteps = {
      'uploaded': 10,
      'processing': 20,
      'extracting': 40,
      'analyzing': 60,
      'generating_topics': 80,
      'training_ai': 90,
      'completed': 100,
      'failed': 0
    };

    return statusSteps[document.processing_status] || 0;
  }
}

module.exports = new AdminPDFProcessingService();

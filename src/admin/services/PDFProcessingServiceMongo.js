const fs = require('fs').promises;
const path = require('path');
const pdf = require('pdf-parse');
const { models } = require('../models/mongodb');
const logger = require('../../utils/logger');
const openaiService = require('../../services/openaiService');
const vectorService = require('../../services/vectorService');

class AdminPDFProcessingServiceMongo {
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
      
      // Create MongoDB document
      const pdfDocument = await models.PDFDocument.create({
        filename: safeFilename,
        originalName: filename,
        filePath: filePath,
        fileSize: stats.size,
        classLevel: parseInt(classLevel),
        subject: subject,
        curriculumBoard: curriculumBoard,
        processingStatus: 'uploaded',
        processingLog: [{
          timestamp: new Date(),
          action: 'uploaded',
          message: 'PDF document uploaded successfully'
        }]
      });

      logger.info(`PDF uploaded: ${filename} for Class ${classLevel} ${subject}`, {
        service: 'admin-pdf-processing-mongo',
        documentId: pdfDocument._id
      });

      return pdfDocument;
    } catch (error) {
      logger.error('Error uploading PDF document', {
        service: 'admin-pdf-processing-mongo',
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
      const document = await models.PDFDocument.findById(documentId);
      if (!document) {
        throw new Error('PDF document not found');
      }

      await this.updateProcessingStatus(documentId, 'processing', 'Starting PDF processing pipeline');

      // Step 1: Extract text content
      const extractedText = await this.extractTextFromPDF(document.filePath);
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
      await document.updateOne({
        processingStatus: 'completed',
        aiConfidenceScore: confidenceScore,
        processedAt: new Date(),
        chaptersExtracted: structuredContent.chapters.length,
        topicsGenerated: topics.length,
        extractionMetadata: {
          totalPages: extractedText.totalPages,
          textLength: extractedText.text.length,
          processingDuration: Math.round((Date.now() - document.createdAt.getTime()) / 1000)
        }
      });

      logger.info(`PDF processing completed for document ${documentId}`, {
        service: 'admin-pdf-processing-mongo',
        documentId,
        confidenceScore
      });

      return document;
    } catch (error) {
      await this.updateProcessingStatus(documentId, 'failed', `Processing failed: ${error.message}`);
      logger.error('Error processing PDF document', {
        service: 'admin-pdf-processing-mongo',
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
        service: 'admin-pdf-processing-mongo',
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
Class Level: ${document.classLevel}
Subject: ${document.subject}
Curriculum Board: ${document.curriculumBoard}

Tasks:
1. Identify all chapters and their boundaries
2. Break each chapter into 4-8 logical topics
3. Extract key concepts, definitions, and examples
4. Identify visual elements (diagrams, charts, tables)
5. Create learning objectives for each topic
6. Assess difficulty level appropriate for Class ${document.classLevel}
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
        service: 'admin-pdf-processing-mongo',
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
          pdfDocumentId: document._id,
          chapterNumber: chapter.number,
          chapterTitle: chapter.title,
          pageStart: parseInt(chapter.page_range.split('-')[0]),
          pageEnd: parseInt(chapter.page_range.split('-')[1]),
          contentType: 'chapter_heading',
          rawContent: chapter.content_summary,
          processedContent: chapter.content_summary,
          learningObjectives: chapter.key_topics,
          difficultyLevel: chapter.difficulty_level,
          estimatedTimeMinutes: Math.round(chapter.estimated_duration_hours * 60),
          confidenceScore: 0.85,
          extractionMetadata: {
            hasExercises: analysis.content_structure.has_exercises,
            hasDiagrams: analysis.content_structure.has_diagrams,
            hasFormulas: analysis.content_structure.has_formulas
          }
        });

        structuredContent.chapters.push(extractedChapter);
        structuredContent.totalTopics += chapter.key_topics.length;
      }

      return structuredContent;
    } catch (error) {
      logger.error('Error extracting structured content', {
        service: 'admin-pdf-processing-mongo',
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
System: Generate detailed learning topics for this chapter from Class ${document.classLevel} ${document.subject} textbook.

Chapter: ${chapter.chapterTitle}
Chapter Summary: ${chapter.processedContent}
Key Topics: ${JSON.stringify(chapter.learningObjectives)}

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
      "examples": [{"title": "Example 1", "content": "Example explanation"}],
      "practice_questions": [{"question": "Question 1", "type": "short_answer"}],
      "common_mistakes": [{"mistake": "Mistake 1", "explanation": "Why it's wrong"}],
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
            extractedContentId: chapter._id,
            classLevel: document.classLevel,
            subject: document.subject,
            chapterNumber: chapter.chapterNumber,
            chapterTitle: chapter.chapterTitle,
            topicNumber: topicInfo.number,
            topicTitle: topicInfo.title,
            topicContent: topicInfo.content,
            learningObjectives: topicInfo.learning_objectives,
            keyConcepts: topicInfo.key_concepts,
            examples: topicInfo.examples || [],
            practiceQuestions: topicInfo.practice_questions || [],
            difficultyLevel: topicInfo.difficulty,
            estimatedTimeMinutes: topicInfo.time_minutes,
            pageReferences: `${chapter.pageStart}-${chapter.pageEnd}`,
            prerequisites: topicInfo.prerequisites || [],
            teachingNotes: topicInfo.teaching_notes,
            commonMistakes: topicInfo.common_mistakes || [],
            aiGeneration: {
              generatedBy: 'gpt-4',
              generatedAt: new Date(),
              prompt: topicGenerationPrompt.substring(0, 500),
              confidence: 0.85
            }
          });

          topics.push(topic);
        }
      }

      return topics;
    } catch (error) {
      logger.error('Error generating topics', {
        service: 'admin-pdf-processing-mongo',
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
            content: topic.topicContent,
            context: `Class ${document.classLevel} ${document.subject} - ${topic.chapterTitle}: ${topic.topicTitle}`
          },
          {
            type: 'example',
            content: JSON.stringify(topic.examples),
            context: `Examples for ${topic.topicTitle}`
          },
          {
            type: 'definition',
            content: JSON.stringify(topic.keyConcepts),
            context: `Key concepts for ${topic.topicTitle}`
          }
        ];

        for (const chunk of knowledgeChunks) {
          // Generate embeddings for vector search
          try {
            const embeddings = await vectorService.generateEmbedding(chunk.content);
            
            const knowledgeEntry = await models.AIKnowledgeBase.create({
              topicId: topic._id,
              knowledgeChunk: chunk.content,
              chunkType: chunk.type,
              embeddings: {
                vector: embeddings,
                model: 'text-embedding-ada-002',
                dimension: 1536,
                generatedAt: new Date()
              },
              confidenceScore: 0.9,
              teachingContext: chunk.context,
              metadata: {
                classLevel: document.classLevel,
                subject: document.subject,
                chapterNumber: topic.chapterNumber,
                topicNumber: topic.topicNumber,
                difficultyLevel: topic.difficultyLevel,
                keywords: topic.keyConcepts.slice(0, 5),
                concepts: topic.keyConcepts
              },
              aiGeneration: {
                sourceModel: 'gpt-4',
                extractionMethod: 'ai_synthesis',
                generatedAt: new Date()
              }
            });

            // Store to vector database
            await knowledgeEntry.storeToPinecone();
          } catch (embeddingError) {
            logger.warn('Failed to generate embeddings for knowledge chunk', {
              service: 'admin-pdf-processing-mongo',
              topicId: topic._id,
              error: embeddingError.message
            });
          }
        }
      }

      logger.info(`Created knowledge base entries for ${topics.length} topics`, {
        service: 'admin-pdf-processing-mongo',
        documentId: document._id
      });
    } catch (error) {
      logger.error('Error creating knowledge base entries', {
        service: 'admin-pdf-processing-mongo',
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
      const topics = await models.Topic.find({})
        .populate({
          path: 'extractedContentId',
          match: { pdfDocumentId: documentId }
        });

      const validTopics = topics.filter(topic => topic.extractedContentId);

      if (validTopics.length === 0) return 0;

      const knowledgeEntries = await models.AIKnowledgeBase.find({
        topicId: { $in: validTopics.map(t => t._id) }
      });

      const avgConfidence = knowledgeEntries.reduce((sum, entry) => sum + entry.confidenceScore, 0) / knowledgeEntries.length;
      return Math.round(avgConfidence * 100) / 100;
    } catch (error) {
      logger.error('Error calculating confidence score', {
        service: 'admin-pdf-processing-mongo',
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
      await models.PDFDocument.findByIdAndUpdate(documentId, {
        processingStatus: status,
        $push: {
          processingLog: {
            timestamp: new Date(),
            action: status,
            message: message
          }
        }
      });
    } catch (error) {
      logger.error('Error updating processing status', {
        service: 'admin-pdf-processing-mongo',
        error: error.message
      });
    }
  }

  /**
   * Update processing log
   */
  async updateProcessingLog(documentId, action, message) {
    try {
      await models.PDFDocument.findByIdAndUpdate(documentId, {
        $push: {
          processingLog: {
            timestamp: new Date(),
            action: action,
            message: message
          }
        }
      });
    } catch (error) {
      logger.error('Error updating processing log', {
        service: 'admin-pdf-processing-mongo',
        error: error.message
      });
    }
  }

  /**
   * Get processing status
   */
  async getProcessingStatus(documentId) {
    try {
      const document = await models.PDFDocument.findById(documentId)
        .populate({
          path: 'extractedContent',
          populate: {
            path: 'topics'
          }
        });

      if (!document) {
        throw new Error('Document not found');
      }

      return {
        id: document._id,
        filename: document.originalName,
        status: document.processingStatus,
        progress: this.calculateProgress(document),
        confidenceScore: document.aiConfidenceScore,
        chaptersExtracted: document.chaptersExtracted,
        topicsGenerated: document.topicsGenerated,
        log: document.processingLog
      };
    } catch (error) {
      logger.error('Error getting processing status', {
        service: 'admin-pdf-processing-mongo',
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

    return statusSteps[document.processingStatus] || 0;
  }
}

module.exports = new AdminPDFProcessingServiceMongo();

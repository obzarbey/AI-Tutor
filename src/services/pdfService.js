const pdfParse = require('pdf-parse');
const logger = require('../utils/logger');
const { DocumentChunk, CurriculumDocument } = require('../models');
const { v4: uuidv4 } = require('uuid');

class PDFService {
  constructor() {
    this.maxChunkSize = 1000; // Maximum characters per chunk
    this.chunkOverlap = 200;   // Overlap between chunks for context
  }

  async extractTextFromPDF(buffer, filename) {
    try {
      const data = await pdfParse(buffer);
      
      const extractedText = data.text;
      const metadata = {
        filename: filename,
        pages: data.numpages,
        info: data.info,
        extractedAt: new Date().toISOString(),
      };

      logger.info('PDF text extracted successfully', {
        filename,
        pages: data.numpages,
        textLength: extractedText.length,
      });

      return {
        text: extractedText,
        metadata: metadata,
      };
    } catch (error) {
      logger.error('Error extracting text from PDF:', error);
      throw new Error(`Failed to extract PDF text: ${error.message}`);
    }
  }

  async processDocument(pdfBuffer, title, description = '', subject = '', level = 'middle') {
    try {
      // Extract text from PDF
      const { text, metadata } = await this.extractTextFromPDF(pdfBuffer, title);
      
      // Create document
      const documentId = uuidv4();
      const document = new CurriculumDocument({
        id: documentId,
        title: title,
        content: text,
        metadata: {
          ...metadata,
          description,
          subject,
          level,
        },
      });

      // Split into chunks
      const chunks = this.chunkText(text, documentId);
      
      logger.info('Document processed successfully', {
        documentId,
        title,
        textLength: text.length,
        chunksCreated: chunks.length,
      });

      return {
        document,
        chunks,
      };
    } catch (error) {
      logger.error('Error processing document:', error);
      throw new Error(`Failed to process document: ${error.message}`);
    }
  }

  chunkText(text, documentId) {
    const chunks = [];
    const sentences = this.splitIntoSentences(text);
    
    let currentChunk = '';
    let chunkIndex = 0;
    
    for (const sentence of sentences) {
      // Check if adding this sentence would exceed chunk size
      if (currentChunk.length + sentence.length > this.maxChunkSize && currentChunk.length > 0) {
        // Create chunk from current content
        chunks.push(this.createChunk(currentChunk.trim(), documentId, chunkIndex));
        chunkIndex++;
        
        // Start new chunk with overlap from previous chunk
        currentChunk = this.getOverlapText(currentChunk) + sentence;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentence;
      }
    }
    
    // Add the last chunk if it has content
    if (currentChunk.trim()) {
      chunks.push(this.createChunk(currentChunk.trim(), documentId, chunkIndex));
    }
    
    return chunks;
  }

  createChunk(content, documentId, chunkIndex) {
    const chunkId = uuidv4();
    
    return new DocumentChunk({
      id: chunkId,
      documentId: documentId,
      content: content,
      metadata: {
        chunkIndex: chunkIndex,
        wordCount: content.split(' ').length,
        characterCount: content.length,
        createdAt: new Date().toISOString(),
      },
    });
  }

  splitIntoSentences(text) {
    // Clean up the text
    const cleanText = text
      .replace(/\s+/g, ' ')              // Replace multiple whitespace with single space
      .replace(/\n+/g, ' ')              // Replace newlines with spaces
      .trim();

    // Split into sentences using multiple delimiters
    const sentences = cleanText
      .split(/[.!?]+/)
      .map(sentence => sentence.trim())
      .filter(sentence => sentence.length > 10) // Filter out very short fragments
      .map(sentence => sentence + '.'); // Add period back

    return sentences;
  }

  getOverlapText(text) {
    if (text.length <= this.chunkOverlap) {
      return text;
    }
    
    // Get the last chunkOverlap characters, but try to break at word boundary
    const overlapText = text.slice(-this.chunkOverlap);
    const lastSpaceIndex = overlapText.indexOf(' ');
    
    if (lastSpaceIndex > 0) {
      return overlapText.slice(lastSpaceIndex + 1);
    }
    
    return overlapText;
  }

  extractMetadataFromText(text) {
    const metadata = {};
    
    // Try to extract common metadata patterns
    const titleMatch = text.match(/^(.{1,100})/);
    if (titleMatch) {
      metadata.extractedTitle = titleMatch[1].trim();
    }
    
    // Look for chapter headings
    const chapterMatches = text.match(/chapter\s+\d+/gi);
    if (chapterMatches) {
      metadata.chapters = chapterMatches.length;
    }
    
    // Look for common educational keywords
    const topics = this.extractTopics(text);
    if (topics.length > 0) {
      metadata.topics = topics;
    }
    
    return metadata;
  }

  extractTopics(text) {
    const topicKeywords = [
      'mathematics', 'algebra', 'geometry', 'calculus', 'statistics',
      'physics', 'chemistry', 'biology', 'science',
      'history', 'geography', 'literature', 'english',
      'programming', 'computer science', 'technology',
      'economics', 'philosophy', 'psychology',
    ];
    
    const foundTopics = [];
    const lowerText = text.toLowerCase();
    
    for (const keyword of topicKeywords) {
      if (lowerText.includes(keyword)) {
        foundTopics.push(keyword);
      }
    }
    
    return [...new Set(foundTopics)]; // Remove duplicates
  }

  validatePDF(buffer) {
    // Check if buffer starts with PDF signature
    const pdfSignature = Buffer.from([0x25, 0x50, 0x44, 0x46]); // %PDF
    
    if (buffer.length < 4) {
      throw new Error('File too small to be a valid PDF');
    }
    
    if (!buffer.slice(0, 4).equals(pdfSignature)) {
      throw new Error('Invalid PDF file format');
    }
    
    // Check file size (max 50MB)
    const maxSize = 50 * 1024 * 1024;
    if (buffer.length > maxSize) {
      throw new Error('PDF file too large (max 50MB)');
    }
    
    return true;
  }

  async extractTableOfContents(text) {
    // Simple TOC extraction - look for numbered sections or chapters
    const tocPatterns = [
      /(?:^|\n)\s*(\d+\.?\s+.{1,100})/gm,           // 1. Chapter Title
      /(?:^|\n)\s*(Chapter\s+\d+\s*.{1,100})/gim,   // Chapter 1 Title
      /(?:^|\n)\s*([A-Z][A-Z\s]{10,50})\s*\n/gm,    // ALL CAPS HEADINGS
    ];
    
    const toc = [];
    
    for (const pattern of tocPatterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        toc.push({
          title: match[1].trim(),
          type: 'heading',
        });
      }
    }
    
    // Remove duplicates and sort
    const uniqueToc = toc
      .filter((item, index, self) => 
        index === self.findIndex(t => t.title === item.title)
      )
      .slice(0, 20); // Limit to first 20 headings
    
    return uniqueToc;
  }
}

module.exports = new PDFService();

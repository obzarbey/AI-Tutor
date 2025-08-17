const { pinecone } = require('../config');
const openaiService = require('./openaiService');
const logger = require('../utils/logger');
const { DocumentChunk, SearchResult } = require('../models');
const { v4: uuidv4 } = require('uuid');

class VectorService {
  constructor() {
    this.indexName = process.env.PINECONE_INDEX_NAME || 'ai-tutor-curriculum';
    this.dimension = 1536; // OpenAI ada-002 embedding dimension
    this.index = null;
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;

    if (!pinecone) {
      logger.warn('Pinecone not configured. Vector search functionality will be limited.');
      this.initialized = true;
      return;
    }

    try {
      // Check if index exists, create if it doesn't
      const existingIndexes = await pinecone.listIndexes();
      const indexExists = existingIndexes.indexes?.some(idx => idx.name === this.indexName);

      if (!indexExists) {
        logger.info(`Creating Pinecone index: ${this.indexName}`);
        await pinecone.createIndex({
          name: this.indexName,
          dimension: this.dimension,
          metric: 'cosine',
          spec: {
            serverless: {
              cloud: 'aws',
              region: 'us-east-1'
            }
          }
        });
        
        // Wait for index to be ready
        await this.waitForIndexReady();
      }

      this.index = pinecone.index(this.indexName);
      this.initialized = true;
      
      logger.info('Vector service initialized successfully');
    } catch (error) {
      logger.error('Error initializing vector service:', error);
      throw new Error(`Failed to initialize vector service: ${error.message}`);
    }
  }

  async waitForIndexReady() {
    const maxWaitTime = 300000; // 5 minutes
    const checkInterval = 5000; // 5 seconds
    let waitTime = 0;

    while (waitTime < maxWaitTime) {
      try {
        const indexStats = await pinecone.describeIndex(this.indexName);
        if (indexStats.status?.ready) {
          logger.info('Pinecone index is ready');
          return;
        }
      } catch (error) {
        // Index might not be ready yet
      }

      await new Promise(resolve => setTimeout(resolve, checkInterval));
      waitTime += checkInterval;
    }

    throw new Error('Timeout waiting for Pinecone index to be ready');
  }

  async storeDocument(documentId, title, chunks) {
    await this.initialize();

    if (!this.index) {
      logger.warn('Vector storage not available. Storing in memory only.');
      return this.storeInMemory(documentId, title, chunks);
    }

    try {
      const vectors = [];
      
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = await openaiService.generateEmbedding(chunk.content);
        
        const vector = {
          id: chunk.id || uuidv4(),
          values: embedding,
          metadata: {
            documentId: documentId,
            title: title,
            content: chunk.content,
            chunkIndex: i,
            wordCount: chunk.content.split(' ').length,
            ...chunk.metadata,
          },
        };
        
        vectors.push(vector);
      }

      // Upload vectors in batches
      const batchSize = 100;
      for (let i = 0; i < vectors.length; i += batchSize) {
        const batch = vectors.slice(i, i + batchSize);
        await this.index.upsert(batch);
        
        logger.info(`Uploaded batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(vectors.length / batchSize)}`);
      }

      logger.info('Document stored in vector database', {
        documentId,
        title,
        chunks: chunks.length,
        vectors: vectors.length,
      });

      return vectors.map(v => v.id);
    } catch (error) {
      logger.error('Error storing document in vector database:', error);
      throw new Error(`Failed to store document: ${error.message}`);
    }
  }

  async searchSimilar(query, limit = 5, threshold = 0.7) {
    await this.initialize();

    if (!this.index) {
      logger.warn('Vector search not available. Using fallback search.');
      return this.fallbackSearch(query, limit);
    }

    try {
      const queryEmbedding = await openaiService.generateEmbedding(query);
      
      const searchResponse = await this.index.query({
        vector: queryEmbedding,
        topK: limit,
        includeMetadata: true,
        includeValues: false,
      });

      const results = searchResponse.matches
        .filter(match => match.score >= threshold)
        .map(match => {
          const chunk = new DocumentChunk({
            id: match.id,
            documentId: match.metadata.documentId,
            content: match.metadata.content,
            metadata: {
              title: match.metadata.title,
              chunkIndex: match.metadata.chunkIndex,
              wordCount: match.metadata.wordCount,
            },
          });

          return new SearchResult({
            chunk: chunk,
            score: match.score,
            relevance: this.calculateRelevance(match.score),
          });
        });

      logger.info('Vector search completed', {
        query: query.substring(0, 100),
        resultsFound: results.length,
        threshold,
      });

      return results;
    } catch (error) {
      logger.error('Error performing vector search:', error);
      throw new Error(`Failed to search documents: ${error.message}`);
    }
  }

  async deleteDocument(documentId) {
    await this.initialize();

    if (!this.index) {
      return this.deleteFromMemory(documentId);
    }

    try {
      // Query for all vectors with this document ID
      const queryResponse = await this.index.query({
        vector: Array(this.dimension).fill(0), // Dummy vector
        topK: 10000, // Large number to get all chunks
        filter: { documentId: documentId },
        includeMetadata: false,
        includeValues: false,
      });

      if (queryResponse.matches.length > 0) {
        const vectorIds = queryResponse.matches.map(match => match.id);
        await this.index.deleteMany(vectorIds);
        
        logger.info('Document deleted from vector database', {
          documentId,
          deletedVectors: vectorIds.length,
        });
      }

      return true;
    } catch (error) {
      logger.error('Error deleting document from vector database:', error);
      throw new Error(`Failed to delete document: ${error.message}`);
    }
  }

  async getIndexStats() {
    await this.initialize();

    if (!this.index) {
      return { status: 'unavailable', vectors: 0 };
    }

    try {
      const stats = await this.index.describeIndexStats();
      return {
        status: 'available',
        vectors: stats.totalVectorCount || 0,
        dimension: this.dimension,
        indexName: this.indexName,
      };
    } catch (error) {
      logger.error('Error getting index stats:', error);
      return { status: 'error', vectors: 0 };
    }
  }

  calculateRelevance(score) {
    // Convert cosine similarity score to relevance percentage
    return Math.round(score * 100);
  }

  // Fallback methods for when Pinecone is not available
  storeInMemory(documentId, title, chunks) {
    // In a real application, you might use Redis or another in-memory store
    logger.warn('Document stored in memory only (Pinecone not available)');
    return chunks.map(() => uuidv4());
  }

  fallbackSearch(query, limit) {
    // Simple fallback search - in a real app, you might use a basic text search
    logger.warn('Using fallback search (Pinecone not available)');
    return [];
  }

  deleteFromMemory(documentId) {
    logger.warn('Document deleted from memory only (Pinecone not available)');
    return true;
  }
}

module.exports = new VectorService();

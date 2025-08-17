// Data models for the AI Tutor application

class TutorResponse {
  constructor({ text, audioUrl, timestamps, metadata = {} }) {
    this.text = text;
    this.audioUrl = audioUrl;
    this.timestamps = timestamps; // Array of { word, start, end }
    this.metadata = {
      generatedAt: new Date().toISOString(),
      model: metadata.model || 'gpt-4',
      voice: metadata.voice || 'default',
      duration: metadata.duration || 0,
      ...metadata,
    };
  }

  toJSON() {
    return {
      text: this.text,
      audioUrl: this.audioUrl,
      timestamps: this.timestamps,
      metadata: this.metadata,
    };
  }
}

class CurriculumDocument {
  constructor({ id, title, content, metadata = {} }) {
    this.id = id;
    this.title = title;
    this.content = content;
    this.metadata = {
      uploadedAt: new Date().toISOString(),
      wordCount: content.split(' ').length,
      ...metadata,
    };
  }

  toJSON() {
    return {
      id: this.id,
      title: this.title,
      content: this.content,
      metadata: this.metadata,
    };
  }
}

class DocumentChunk {
  constructor({ id, documentId, content, embedding, metadata = {} }) {
    this.id = id;
    this.documentId = documentId;
    this.content = content;
    this.embedding = embedding;
    this.metadata = {
      chunkIndex: metadata.chunkIndex || 0,
      wordCount: content.split(' ').length,
      ...metadata,
    };
  }

  toJSON() {
    return {
      id: this.id,
      documentId: this.documentId,
      content: this.content,
      metadata: this.metadata,
    };
  }
}

class SearchResult {
  constructor({ chunk, score, relevance }) {
    this.chunk = chunk;
    this.score = score;
    this.relevance = relevance;
  }

  toJSON() {
    return {
      content: this.chunk.content,
      score: this.score,
      relevance: this.relevance,
      metadata: this.chunk.metadata,
    };
  }
}

class AudioTimestamp {
  constructor({ word, start, end, confidence = 1.0 }) {
    this.word = word;
    this.start = start; // Start time in seconds
    this.end = end;     // End time in seconds
    this.confidence = confidence;
  }

  toJSON() {
    return {
      word: this.word,
      start: this.start,
      end: this.end,
      confidence: this.confidence,
    };
  }
}

class LessonSession {
  constructor({ id, userId, topic, responses = [], metadata = {} }) {
    this.id = id;
    this.userId = userId;
    this.topic = topic;
    this.responses = responses;
    this.metadata = {
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      totalDuration: 0,
      ...metadata,
    };
  }

  addResponse(response) {
    this.responses.push(response);
    this.metadata.lastUpdated = new Date().toISOString();
  }

  toJSON() {
    return {
      id: this.id,
      userId: this.userId,
      topic: this.topic,
      responses: this.responses.map(r => r.toJSON()),
      metadata: this.metadata,
    };
  }
}

module.exports = {
  TutorResponse,
  CurriculumDocument,
  DocumentChunk,
  SearchResult,
  AudioTimestamp,
  LessonSession,
};

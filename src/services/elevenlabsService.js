const axios = require('axios');
const { elevenlabsConfig } = require('../config');
const logger = require('../utils/logger');
const { AudioTimestamp } = require('../models');

class ElevenLabsService {
  constructor() {
    this.apiKey = elevenlabsConfig.apiKey;
    this.voiceId = elevenlabsConfig.voiceId;
    this.baseUrl = elevenlabsConfig.baseUrl;
    
    if (!this.apiKey) {
      logger.warn('ElevenLabs API key not configured. TTS functionality will be limited.');
    }
  }

  async generateSpeechWithTimestamps(text, voiceId = null) {
    if (!this.apiKey) {
      throw new Error('ElevenLabs API key not configured');
    }

    try {
      const voice = voiceId || this.voiceId;
      
      // Generate speech with timestamps
      const response = await axios.post(
        `${this.baseUrl}/text-to-speech/${voice}/with-timestamps`,
        {
          text: text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true
          },
          output_format: 'mp3_44100_128',
          apply_text_normalization: 'auto'
        },
        {
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'xi-api-key': this.apiKey,
          },
          responseType: 'json',
        }
      );

      const { audio_base64, alignment } = response.data;
      
      // Parse timestamps
      const timestamps = this.parseAlignmentData(alignment, text);
      
      logger.info('Generated speech with timestamps', {
        textLength: text.length,
        audioSize: audio_base64.length,
        timestampCount: timestamps.length,
        voiceId: voice,
      });

      return {
        audioBase64: audio_base64,
        timestamps: timestamps,
        duration: this.calculateDuration(timestamps),
      };
    } catch (error) {
      logger.error('Error generating speech with ElevenLabs:', error);
      
      if (error.response?.status === 401) {
        throw new Error('Invalid ElevenLabs API key');
      }
      if (error.response?.status === 402) {
        throw new Error('ElevenLabs quota exceeded');
      }
      if (error.response?.status === 422) {
        throw new Error('Invalid request parameters for ElevenLabs');
      }
      
      throw new Error(`Failed to generate speech: ${error.message}`);
    }
  }

  async generateSpeech(text, voiceId = null) {
    if (!this.apiKey) {
      // Fallback: return mock data for development
      return this.generateMockSpeech(text);
    }

    try {
      const voice = voiceId || this.voiceId;
      
      const response = await axios.post(
        `${this.baseUrl}/text-to-speech/${voice}`,
        {
          text: text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true
          },
          output_format: 'mp3_44100_128',
        },
        {
          headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': this.apiKey,
          },
          responseType: 'arraybuffer',
        }
      );

      const audioBuffer = Buffer.from(response.data);
      const audioBase64 = audioBuffer.toString('base64');
      
      // Generate approximate timestamps for word-level sync
      const timestamps = this.generateApproximateTimestamps(text);

      logger.info('Generated speech', {
        textLength: text.length,
        audioSize: audioBuffer.length,
        timestampCount: timestamps.length,
        voiceId: voice,
      });

      return {
        audioBase64,
        timestamps,
        duration: this.calculateDuration(timestamps),
      };
    } catch (error) {
      logger.error('Error generating speech:', error);
      
      // Fallback to mock for development
      if (process.env.NODE_ENV === 'development') {
        logger.warn('Falling back to mock speech generation');
        return this.generateMockSpeech(text);
      }
      
      throw new Error(`Failed to generate speech: ${error.message}`);
    }
  }

  parseAlignmentData(alignment, originalText) {
    if (!alignment || !alignment.characters) {
      return this.generateApproximateTimestamps(originalText);
    }

    const timestamps = [];
    let currentWord = '';
    let wordStart = 0;
    
    for (let i = 0; i < alignment.characters.length; i++) {
      const charData = alignment.characters[i];
      const char = charData.character;
      
      if (char === ' ' || i === alignment.characters.length - 1) {
        if (currentWord.trim()) {
          timestamps.push(new AudioTimestamp({
            word: currentWord.trim(),
            start: wordStart,
            end: charData.start_time_seconds,
            confidence: 1.0,
          }));
        }
        currentWord = '';
        wordStart = charData.end_time_seconds;
      } else {
        if (currentWord === '') {
          wordStart = charData.start_time_seconds;
        }
        currentWord += char;
      }
    }

    return timestamps;
  }

  generateApproximateTimestamps(text) {
    const words = text.split(/\s+/).filter(word => word.length > 0);
    const avgWordsPerMinute = 150; // Average speaking rate
    const avgWordDuration = 60 / avgWordsPerMinute; // seconds per word
    
    const timestamps = [];
    let currentTime = 0;
    
    words.forEach(word => {
      const cleanWord = word.replace(/[^\w]/g, '');
      const duration = Math.max(0.3, cleanWord.length * 0.1 + 0.2); // Estimate based on word length
      
      timestamps.push(new AudioTimestamp({
        word: word,
        start: currentTime,
        end: currentTime + duration,
        confidence: 0.8,
      }));
      
      currentTime += duration + 0.1; // Add small pause between words
    });

    return timestamps;
  }

  generateMockSpeech(text) {
    // Generate mock audio data for development
    const timestamps = this.generateApproximateTimestamps(text);
    
    // Create a small mock audio file (1 second of silence in base64)
    const mockAudioBase64 = 'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjQ1LjEwMAAAAAAAAAAAAAAA//NIQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';
    
    logger.info('Generated mock speech', {
      textLength: text.length,
      timestampCount: timestamps.length,
      mode: 'development',
    });

    return {
      audioBase64: mockAudioBase64,
      timestamps: timestamps,
      duration: this.calculateDuration(timestamps),
    };
  }

  calculateDuration(timestamps) {
    if (!timestamps || timestamps.length === 0) return 0;
    return Math.max(...timestamps.map(t => t.end));
  }

  async getAvailableVoices() {
    if (!this.apiKey) {
      return this.getMockVoices();
    }

    try {
      const response = await axios.get(`${this.baseUrl}/voices`, {
        headers: {
          'xi-api-key': this.apiKey,
        },
      });

      return response.data.voices.map(voice => ({
        id: voice.voice_id,
        name: voice.name,
        description: voice.description,
        category: voice.category,
        labels: voice.labels,
      }));
    } catch (error) {
      logger.error('Error fetching voices:', error);
      return this.getMockVoices();
    }
  }

  getMockVoices() {
    return [
      {
        id: 'mock-voice-1',
        name: 'Sarah (Mock)',
        description: 'A warm, friendly female voice',
        category: 'professional',
        labels: { accent: 'american', age: 'young_adult', gender: 'female' },
      },
      {
        id: 'mock-voice-2',
        name: 'David (Mock)',
        description: 'A clear, authoritative male voice',
        category: 'professional',
        labels: { accent: 'british', age: 'middle_aged', gender: 'male' },
      },
    ];
  }
}

module.exports = new ElevenLabsService();

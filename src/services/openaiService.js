const { openai } = require('../config');
const logger = require('../utils/logger');

class OpenAIService {
  constructor() {
    this.model = process.env.OPENAI_MODEL || 'gpt-4-1106-preview';
  }

  async generateExplanation(topic, context = '', level = 'middle', format = 'explanation') {
    try {
      const systemPrompt = this.buildSystemPrompt(level, format);
      const userPrompt = this.buildUserPrompt(topic, context);

      const response = await openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 2000,
        presence_penalty: 0.1,
        frequency_penalty: 0.1,
      });

      const explanation = response.choices[0].message.content;
      
      logger.info('Generated explanation', {
        topic,
        level,
        format,
        tokensUsed: response.usage.total_tokens,
      });

      return explanation;
    } catch (error) {
      logger.error('Error generating explanation:', error);
      throw new Error(`Failed to generate explanation: ${error.message}`);
    }
  }

  async generateEmbedding(text) {
    try {
      const response = await openai.embeddings.create({
        model: 'text-embedding-ada-002',
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      throw new Error(`Failed to generate embedding: ${error.message}`);
    }
  }

  async enhanceExplanationWithRAG(topic, relevantChunks, level = 'middle', format = 'explanation') {
    try {
      const contextText = relevantChunks
        .map(chunk => chunk.content)
        .join('\n\n---\n\n');

      const systemPrompt = `You are an expert AI tutor. Use the provided curriculum content to explain the topic accurately and thoroughly. 

Guidelines:
- Base your explanation on the provided curriculum content
- Adapt the explanation to ${level} school level
- Use a ${format} format
- If the curriculum doesn't cover the topic, acknowledge this and provide general guidance
- Break down complex concepts into digestible parts
- Use examples and analogies appropriate for the education level
- Structure your response with clear headings and bullet points
- Keep explanations engaging and educational

Curriculum Content:
${contextText}`;

      const userPrompt = `Please explain: ${topic}`;

      const response = await openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 2000,
        presence_penalty: 0.1,
        frequency_penalty: 0.1,
      });

      const explanation = response.choices[0].message.content;
      
      logger.info('Generated RAG-enhanced explanation', {
        topic,
        level,
        format,
        contextChunks: relevantChunks.length,
        tokensUsed: response.usage.total_tokens,
      });

      return explanation;
    } catch (error) {
      logger.error('Error generating RAG explanation:', error);
      throw new Error(`Failed to generate enhanced explanation: ${error.message}`);
    }
  }

  buildSystemPrompt(level, format) {
    const levelDescriptions = {
      elementary: 'elementary school students (ages 6-11) with simple language and basic concepts',
      middle: 'middle school students (ages 11-14) with moderate complexity',
      high: 'high school students (ages 14-18) with advanced concepts',
      college: 'college students with sophisticated understanding',
      adult: 'adult learners with professional-level explanations'
    };

    const formatDescriptions = {
      explanation: 'a comprehensive, structured explanation',
      summary: 'a concise summary hitting key points',
      detailed: 'an in-depth, detailed analysis',
      simple: 'a simple, easy-to-understand overview'
    };

    return `You are an expert AI tutor with a warm, encouraging teaching style. Your goal is to explain topics clearly and help students understand concepts thoroughly.

Target Audience: ${levelDescriptions[level]}
Response Format: ${formatDescriptions[format]}

Teaching Guidelines:
- Use clear, structured explanations with logical flow
- Break complex topics into digestible parts
- Include relevant examples and analogies
- Use encouraging and positive language
- Structure responses with headers, bullet points, and clear sections
- End with a brief summary or key takeaways
- Suggest follow-up questions or related topics when appropriate

Response Structure:
1. Brief introduction to the topic
2. Main explanation broken into clear sections
3. Examples or analogies
4. Summary of key points
5. Suggested next steps or related topics

Keep explanations engaging, accurate, and appropriate for the target audience.`;
  }

  buildUserPrompt(topic, context) {
    let prompt = `Please explain: ${topic}`;
    
    if (context && context.trim()) {
      prompt += `\n\nAdditional context: ${context}`;
    }

    return prompt;
  }
}

module.exports = new OpenAIService();

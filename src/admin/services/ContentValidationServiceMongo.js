const { models } = require('../models/mongodb');
const logger = require('../../utils/logger');
const openaiService = require('../../services/openaiService');

class AdminContentValidationServiceMongo {
  constructor() {
    this.validationCriteria = {
      accuracy: {
        weight: 0.35,
        factors: ['factual_correctness', 'curriculum_alignment', 'concept_clarity']
      },
      pedagogy: {
        weight: 0.25,
        factors: ['age_appropriateness', 'learning_progression', 'engagement_potential']
      },
      completeness: {
        weight: 0.20,
        factors: ['topic_coverage', 'example_quality', 'assessment_alignment']
      },
      clarity: {
        weight: 0.20,
        factors: ['language_clarity', 'concept_explanation', 'visual_support']
      }
    };
  }

  /**
   * Validate all content for a PDF document
   */
  async validateDocumentContent(documentId) {
    try {
      const document = await models.PDFDocument.findById(documentId)
        .populate('extractedContent');

      if (!document) {
        throw new Error('Document not found');
      }

      const validationResults = {
        documentId: documentId,
        overallScore: 0,
        categoryScores: {},
        contentValidations: [],
        recommendations: [],
        validatedAt: new Date()
      };

      // Validate each extracted content piece
      for (const content of document.extractedContent) {
        const contentValidation = await this.validateExtractedContent(content, document);
        validationResults.contentValidations.push(contentValidation);
      }

      // Calculate overall scores
      validationResults.overallScore = this.calculateOverallScore(validationResults.contentValidations);
      validationResults.categoryScores = this.calculateCategoryScores(validationResults.contentValidations);
      validationResults.recommendations = await this.generateRecommendations(validationResults);

      // Create validation record
      const validationRecord = await models.ContentValidation.create({
        pdfDocumentId: documentId,
        contentType: 'document',
        validationStatus: 'completed',
        overallScore: validationResults.overallScore,
        detailedScores: {
          accuracy: validationResults.categoryScores.accuracy || 0,
          pedagogy: validationResults.categoryScores.pedagogy || 0,
          completeness: validationResults.categoryScores.completeness || 0,
          clarity: validationResults.categoryScores.clarity || 0
        },
        validationCriteria: Object.keys(this.validationCriteria),
        issues: this.extractIssues(validationResults.contentValidations),
        recommendations: validationResults.recommendations,
        validatorNotes: 'Automated validation completed',
        aiValidation: {
          model: 'gpt-4',
          confidence: this.calculateValidationConfidence(validationResults),
          validatedAt: new Date()
        },
        metadata: {
          classLevel: document.classLevel,
          subject: document.subject,
          totalContent: document.extractedContent.length,
          processingTime: Date.now() - document.createdAt.getTime()
        }
      });

      logger.info(`Content validation completed for document ${documentId}`, {
        service: 'admin-content-validation-mongo',
        overallScore: validationResults.overallScore,
        validationId: validationRecord._id
      });

      return validationRecord;
    } catch (error) {
      logger.error('Error validating document content', {
        service: 'admin-content-validation-mongo',
        documentId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Validate individual extracted content
   */
  async validateExtractedContent(content, document) {
    try {
      const validationPrompt = `
System: You are an educational content quality assessor. Evaluate the extracted textbook content for curriculum compliance and educational effectiveness.

Content Details:
- Class Level: ${document.classLevel}
- Subject: ${document.subject}
- Curriculum Board: ${document.curriculumBoard}
- Chapter: ${content.chapterTitle}
- Content Type: ${content.contentType}

Content to Validate:
${content.processedContent.substring(0, 2000)}

Learning Objectives:
${JSON.stringify(content.learningObjectives)}

Assessment Criteria:
1. ACCURACY (35%): Factual correctness, curriculum alignment, concept clarity
2. PEDAGOGY (25%): Age-appropriateness, learning progression, engagement
3. COMPLETENESS (20%): Topic coverage, example quality, assessment alignment
4. CLARITY (20%): Language clarity, concept explanation, visual support

For each criterion, provide:
- Score (0-100)
- Specific feedback
- Issues found
- Improvement suggestions

Output Format (JSON):
{
  "validation_results": {
    "accuracy": {
      "score": 85,
      "feedback": "Content is factually accurate and aligns well with NCERT curriculum",
      "issues": ["Minor terminology inconsistency in definition"],
      "suggestions": ["Standardize terminology usage"]
    },
    "pedagogy": {
      "score": 78,
      "feedback": "Age-appropriate but could use more engaging examples",
      "issues": ["Limited real-world connections"],
      "suggestions": ["Add practical applications and examples"]
    },
    "completeness": {
      "score": 82,
      "feedback": "Good topic coverage with adequate examples",
      "issues": ["Missing assessment questions"],
      "suggestions": ["Include practice problems and quizzes"]
    },
    "clarity": {
      "score": 88,
      "feedback": "Clear explanations with good structure",
      "issues": ["Some complex sentences for grade level"],
      "suggestions": ["Simplify language where possible"]
    }
  },
  "overall_assessment": {
    "strengths": ["Clear concept explanations", "Good structure"],
    "weaknesses": ["Limited engagement elements", "Missing assessments"],
    "priority_fixes": ["Add practice questions", "Include real-world examples"],
    "approval_recommendation": "approve_with_modifications"
  },
  "curriculum_compliance": {
    "alignment_score": 92,
    "missing_topics": [],
    "extra_topics": [],
    "depth_assessment": "appropriate"
  }
}
`;

      const response = await openaiService.generateCompletion(validationPrompt, {
        maxTokens: 2000,
        temperature: 0.3
      });

      const aiValidation = JSON.parse(response);

      // Create detailed validation record
      const validation = {
        contentId: content._id,
        chapterTitle: content.chapterTitle,
        scores: aiValidation.validation_results,
        overallAssessment: aiValidation.overall_assessment,
        curriculumCompliance: aiValidation.curriculum_compliance,
        aiAnalysis: {
          model: 'gpt-4',
          confidence: this.calculateContentConfidence(aiValidation),
          analysisAt: new Date()
        }
      };

      return validation;
    } catch (error) {
      logger.error('Error validating extracted content', {
        service: 'admin-content-validation-mongo',
        contentId: content._id,
        error: error.message
      });
      
      // Return fallback validation
      return {
        contentId: content._id,
        chapterTitle: content.chapterTitle,
        scores: {
          accuracy: { score: 50, feedback: 'Validation failed - manual review required' },
          pedagogy: { score: 50, feedback: 'Validation failed - manual review required' },
          completeness: { score: 50, feedback: 'Validation failed - manual review required' },
          clarity: { score: 50, feedback: 'Validation failed - manual review required' }
        },
        overallAssessment: {
          approval_recommendation: 'manual_review_required'
        },
        error: error.message
      };
    }
  }

  /**
   * Validate topic content quality
   */
  async validateTopicContent(topicId) {
    try {
      const topic = await models.Topic.findById(topicId)
        .populate('extractedContentId');

      if (!topic) {
        throw new Error('Topic not found');
      }

      const validationPrompt = `
System: Evaluate this educational topic for quality, accuracy, and pedagogical effectiveness.

Topic Details:
- Subject: ${topic.subject}
- Class Level: ${topic.classLevel}
- Chapter: ${topic.chapterTitle}
- Topic: ${topic.topicTitle}
- Difficulty: ${topic.difficultyLevel}

Content:
${topic.topicContent}

Learning Objectives:
${JSON.stringify(topic.learningObjectives)}

Key Concepts:
${JSON.stringify(topic.keyConcepts)}

Examples:
${JSON.stringify(topic.examples)}

Practice Questions:
${JSON.stringify(topic.practiceQuestions)}

Validate for:
1. Concept accuracy and curriculum alignment
2. Age-appropriate language and examples
3. Learning objective achievement potential
4. Practice question quality and relevance
5. Overall pedagogical effectiveness

Output Format (JSON):
{
  "topic_validation": {
    "content_quality": {
      "score": 85,
      "strengths": ["Clear explanations", "Good examples"],
      "issues": ["Missing visual aids"],
      "improvements": ["Add diagrams or charts"]
    },
    "learning_alignment": {
      "score": 90,
      "objective_coverage": "excellent",
      "concept_clarity": "high",
      "progression_logic": "appropriate"
    },
    "assessment_quality": {
      "score": 75,
      "question_variety": "good",
      "difficulty_appropriate": true,
      "missing_types": ["visual problems", "application questions"]
    },
    "engagement_potential": {
      "score": 70,
      "real_world_connections": "limited",
      "interactive_elements": "none",
      "student_appeal": "moderate"
    }
  },
  "recommendations": [
    "Add visual learning aids",
    "Include real-world applications",
    "Create interactive practice activities"
  ],
  "approval_status": "approved_with_suggestions"
}
`;

      const response = await openaiService.generateCompletion(validationPrompt, {
        maxTokens: 1500,
        temperature: 0.3
      });

      const validation = JSON.parse(response);

      // Calculate overall score
      const scores = validation.topic_validation;
      const overallScore = Math.round(
        (scores.content_quality.score + 
         scores.learning_alignment.score + 
         scores.assessment_quality.score + 
         scores.engagement_potential.score) / 4
      );

      // Create validation record
      const topicValidation = await models.ContentValidation.create({
        contentType: 'topic',
        contentId: topicId,
        validationStatus: 'completed',
        overallScore: overallScore,
        detailedScores: {
          content_quality: scores.content_quality.score,
          learning_alignment: scores.learning_alignment.score,
          assessment_quality: scores.assessment_quality.score,
          engagement_potential: scores.engagement_potential.score
        },
        validationCriteria: ['content_quality', 'learning_alignment', 'assessment_quality', 'engagement_potential'],
        issues: this.extractTopicIssues(validation),
        recommendations: validation.recommendations,
        approvalStatus: validation.approval_status,
        validatorNotes: 'AI-powered topic validation',
        aiValidation: {
          model: 'gpt-4',
          confidence: 0.85,
          validatedAt: new Date(),
          rawResponse: validation
        },
        metadata: {
          topicTitle: topic.topicTitle,
          classLevel: topic.classLevel,
          subject: topic.subject,
          difficultyLevel: topic.difficultyLevel
        }
      });

      logger.info(`Topic validation completed for ${topicId}`, {
        service: 'admin-content-validation-mongo',
        overallScore,
        validationId: topicValidation._id
      });

      return topicValidation;
    } catch (error) {
      logger.error('Error validating topic content', {
        service: 'admin-content-validation-mongo',
        topicId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Batch validate multiple topics
   */
  async batchValidateTopics(topicIds) {
    try {
      const validations = [];
      const batchSize = 5; // Process in batches to avoid overwhelming the AI service

      for (let i = 0; i < topicIds.length; i += batchSize) {
        const batch = topicIds.slice(i, i + batchSize);
        const batchPromises = batch.map(topicId => this.validateTopicContent(topicId));
        const batchResults = await Promise.allSettled(batchPromises);
        
        batchResults.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            validations.push(result.value);
          } else {
            logger.error(`Failed to validate topic ${batch[index]}`, {
              service: 'admin-content-validation-mongo',
              error: result.reason
            });
          }
        });

        // Add small delay between batches
        if (i + batchSize < topicIds.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      return validations;
    } catch (error) {
      logger.error('Error in batch topic validation', {
        service: 'admin-content-validation-mongo',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get validation summary for a document
   */
  async getValidationSummary(documentId) {
    try {
      const validations = await models.ContentValidation.find({
        $or: [
          { pdfDocumentId: documentId },
          { contentId: { $in: await this.getDocumentContentIds(documentId) } }
        ]
      }).sort({ createdAt: -1 });

      if (validations.length === 0) {
        return {
          documentId,
          status: 'not_validated',
          message: 'No validation records found'
        };
      }

      const documentValidation = validations.find(v => v.pdfDocumentId?.toString() === documentId);
      const topicValidations = validations.filter(v => v.contentType === 'topic');

      const summary = {
        documentId,
        overallValidation: documentValidation ? {
          score: documentValidation.overallScore,
          status: documentValidation.validationStatus,
          categoryScores: documentValidation.detailedScores,
          recommendations: documentValidation.recommendations,
          validatedAt: documentValidation.createdAt
        } : null,
        topicValidations: {
          total: topicValidations.length,
          averageScore: topicValidations.length > 0 ? 
            Math.round(topicValidations.reduce((sum, v) => sum + v.overallScore, 0) / topicValidations.length) : 0,
          approvedTopics: topicValidations.filter(v => v.approvalStatus?.includes('approved')).length,
          issuesFound: topicValidations.reduce((sum, v) => sum + (v.issues?.length || 0), 0)
        },
        qualityMetrics: this.calculateQualityMetrics(validations),
        lastValidated: validations[0].createdAt
      };

      return summary;
    } catch (error) {
      logger.error('Error getting validation summary', {
        service: 'admin-content-validation-mongo',
        documentId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Manual validation approval/rejection
   */
  async updateValidationStatus(validationId, status, reviewerNotes) {
    try {
      const validation = await models.ContentValidation.findByIdAndUpdate(
        validationId,
        {
          approvalStatus: status,
          reviewerNotes: reviewerNotes,
          reviewedAt: new Date(),
          manualReview: {
            reviewedBy: 'admin', // In real app, this would be the actual reviewer ID
            reviewedAt: new Date(),
            decision: status,
            notes: reviewerNotes
          }
        },
        { new: true }
      );

      logger.info(`Validation status updated`, {
        service: 'admin-content-validation-mongo',
        validationId,
        newStatus: status
      });

      return validation;
    } catch (error) {
      logger.error('Error updating validation status', {
        service: 'admin-content-validation-mongo',
        validationId,
        error: error.message
      });
      throw error;
    }
  }

  // Helper methods
  calculateOverallScore(validations) {
    if (validations.length === 0) return 0;
    
    const totalScore = validations.reduce((sum, validation) => {
      const scores = validation.scores;
      const weightedScore = 
        (scores.accuracy?.score || 0) * this.validationCriteria.accuracy.weight +
        (scores.pedagogy?.score || 0) * this.validationCriteria.pedagogy.weight +
        (scores.completeness?.score || 0) * this.validationCriteria.completeness.weight +
        (scores.clarity?.score || 0) * this.validationCriteria.clarity.weight;
      return sum + weightedScore;
    }, 0);

    return Math.round(totalScore / validations.length);
  }

  calculateCategoryScores(validations) {
    if (validations.length === 0) return {};

    const categories = ['accuracy', 'pedagogy', 'completeness', 'clarity'];
    const categoryScores = {};

    categories.forEach(category => {
      const scores = validations
        .map(v => v.scores[category]?.score || 0)
        .filter(score => score > 0);
      
      categoryScores[category] = scores.length > 0 ? 
        Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0;
    });

    return categoryScores;
  }

  async generateRecommendations(validationResults) {
    const recommendations = [];
    const issues = this.extractIssues(validationResults.contentValidations);

    // Analyze common issues and generate recommendations
    const commonIssues = this.analyzeCommonIssues(issues);
    
    if (commonIssues.clarity > 0.3) {
      recommendations.push({
        priority: 'high',
        category: 'clarity',
        message: 'Consider simplifying language and improving concept explanations',
        affectedContent: Math.round(commonIssues.clarity * validationResults.contentValidations.length)
      });
    }

    if (commonIssues.engagement > 0.4) {
      recommendations.push({
        priority: 'medium',
        category: 'engagement',
        message: 'Add more real-world examples and interactive elements',
        affectedContent: Math.round(commonIssues.engagement * validationResults.contentValidations.length)
      });
    }

    if (validationResults.overallScore < 70) {
      recommendations.push({
        priority: 'high',
        category: 'overall',
        message: 'Content requires significant improvement before approval',
        affectedContent: validationResults.contentValidations.length
      });
    }

    return recommendations;
  }

  extractIssues(validations) {
    const allIssues = [];
    validations.forEach(validation => {
      Object.values(validation.scores).forEach(scoreData => {
        if (scoreData.issues) {
          allIssues.push(...scoreData.issues);
        }
      });
    });
    return allIssues;
  }

  extractTopicIssues(validation) {
    const issues = [];
    Object.values(validation.topic_validation).forEach(category => {
      if (category.issues) {
        issues.push(...category.issues);
      }
    });
    return issues;
  }

  analyzeCommonIssues(issues) {
    const totalIssues = issues.length;
    if (totalIssues === 0) return {};

    const issueCategories = {
      clarity: issues.filter(issue => 
        issue.toLowerCase().includes('clarity') || 
        issue.toLowerCase().includes('complex') ||
        issue.toLowerCase().includes('unclear')
      ).length / totalIssues,
      
      engagement: issues.filter(issue => 
        issue.toLowerCase().includes('engagement') || 
        issue.toLowerCase().includes('example') ||
        issue.toLowerCase().includes('real-world')
      ).length / totalIssues,
      
      accuracy: issues.filter(issue => 
        issue.toLowerCase().includes('accuracy') || 
        issue.toLowerCase().includes('incorrect') ||
        issue.toLowerCase().includes('error')
      ).length / totalIssues
    };

    return issueCategories;
  }

  calculateContentConfidence(aiValidation) {
    const scores = Object.values(aiValidation.validation_results);
    const avgScore = scores.reduce((sum, s) => sum + s.score, 0) / scores.length;
    return Math.min(0.95, avgScore / 100 + 0.1);
  }

  calculateValidationConfidence(validationResults) {
    return validationResults.overallScore > 80 ? 0.9 : 
           validationResults.overallScore > 60 ? 0.7 : 0.5;
  }

  async getDocumentContentIds(documentId) {
    const content = await models.ExtractedContent.find({ pdfDocumentId: documentId });
    const topics = await models.Topic.find({ 
      extractedContentId: { $in: content.map(c => c._id) } 
    });
    return [...content.map(c => c._id), ...topics.map(t => t._id)];
  }

  calculateQualityMetrics(validations) {
    const scores = validations.map(v => v.overallScore);
    return {
      average: scores.length > 0 ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length) : 0,
      highest: Math.max(...scores, 0),
      lowest: Math.min(...scores, 100),
      distribution: {
        excellent: scores.filter(s => s >= 90).length,
        good: scores.filter(s => s >= 70 && s < 90).length,
        fair: scores.filter(s => s >= 50 && s < 70).length,
        poor: scores.filter(s => s < 50).length
      }
    };
  }
}

module.exports = new AdminContentValidationServiceMongo();

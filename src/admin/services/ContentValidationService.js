const { models } = require('../models');
const logger = require('../../utils/logger');
const openaiService = require('../../services/openaiService');

class AdminContentValidationService {
  constructor() {
    this.validationCriteria = {
      content_accuracy: {
        weight: 0.3,
        description: 'Factual accuracy and curriculum alignment'
      },
      pedagogical_quality: {
        weight: 0.25,
        description: 'Educational effectiveness and teaching quality'
      },
      age_appropriateness: {
        weight: 0.2,
        description: 'Suitable for target age group and cognitive level'
      },
      language_clarity: {
        weight: 0.15,
        description: 'Clear language and comprehensible explanations'
      },
      completeness: {
        weight: 0.1,
        description: 'Comprehensive coverage of learning objectives'
      }
    };
  }

  /**
   * Validate entire PDF document content
   */
  async validateDocumentContent(documentId) {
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

      if (!document) {
        throw new Error('PDF document not found');
      }

      logger.info(`Starting content validation for document ${documentId}`, {
        service: 'admin-content-validation',
        documentId
      });

      // Validate each topic
      const topicValidations = [];
      for (const content of document.extractedContent) {
        for (const topic of content.topics) {
          const validation = await this.validateTopic(topic);
          topicValidations.push(validation);
        }
      }

      // Calculate overall document validation
      const overallValidation = await this.calculateOverallValidation(document, topicValidations);

      // Update document validation status
      await document.update({
        validation_status: overallValidation.status,
        quality_score: overallValidation.overall_score
      });

      logger.info(`Content validation completed for document ${documentId}`, {
        service: 'admin-content-validation',
        documentId,
        overallScore: overallValidation.overall_score,
        status: overallValidation.status
      });

      return {
        documentId,
        overallValidation,
        topicValidations,
        summary: {
          totalTopics: topicValidations.length,
          approvedTopics: topicValidations.filter(v => v.status === 'approved').length,
          pendingTopics: topicValidations.filter(v => v.status === 'needs_review').length,
          rejectedTopics: topicValidations.filter(v => v.status === 'rejected').length
        }
      };
    } catch (error) {
      logger.error('Error validating document content', {
        service: 'admin-content-validation',
        documentId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Validate individual topic content
   */
  async validateTopic(topic) {
    try {
      // Run AI-powered content validation
      const aiValidation = await this.runAIValidation(topic);
      
      // Calculate weighted scores
      const weightedScores = this.calculateWeightedScores(aiValidation.scores);
      
      // Determine validation status
      const status = this.determineValidationStatus(weightedScores.overall_score);
      
      // Create validation record
      const validation = await models.ContentValidation.create({
        topic_id: topic.id,
        content_type: 'topic',
        validation_criteria: this.validationCriteria,
        accuracy_score: aiValidation.scores.content_accuracy,
        pedagogical_score: aiValidation.scores.pedagogical_quality,
        age_appropriateness_score: aiValidation.scores.age_appropriateness,
        language_score: aiValidation.scores.language_clarity,
        completeness_score: aiValidation.scores.completeness,
        overall_score: weightedScores.overall_score,
        validation_status: status,
        feedback_comments: aiValidation.feedback,
        improvement_suggestions: aiValidation.suggestions,
        validated_by: 'AI_SYSTEM',
        validated_at: new Date()
      });

      return {
        topicId: topic.id,
        topicTitle: topic.topic_title,
        validation,
        status,
        scores: aiValidation.scores,
        overallScore: weightedScores.overall_score,
        feedback: aiValidation.feedback,
        suggestions: aiValidation.suggestions
      };
    } catch (error) {
      logger.error('Error validating topic', {
        service: 'admin-content-validation',
        topicId: topic.id,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * AI-powered content validation
   */
  async runAIValidation(topic) {
    try {
      const validationPrompt = `
System: You are an expert educational content validator. Evaluate this learning topic for quality, accuracy, and pedagogical effectiveness.

Topic Details:
Class Level: ${topic.class_level}
Subject: ${topic.subject}
Chapter: ${topic.chapter_title}
Topic: ${topic.topic_title}

Content:
${topic.topic_content}

Learning Objectives:
${JSON.stringify(topic.learning_objectives)}

Key Concepts:
${JSON.stringify(topic.key_concepts)}

Examples:
${JSON.stringify(topic.examples)}

Practice Questions:
${JSON.stringify(topic.practice_questions)}

Validation Criteria:
1. Content Accuracy (0-100): Factual correctness and curriculum alignment
2. Pedagogical Quality (0-100): Educational effectiveness and teaching methodology
3. Age Appropriateness (0-100): Suitable for Class ${topic.class_level} students
4. Language Clarity (0-100): Clear, understandable explanations
5. Completeness (0-100): Comprehensive coverage of learning objectives

Output Format (JSON):
{
  "scores": {
    "content_accuracy": 85,
    "pedagogical_quality": 78,
    "age_appropriateness": 92,
    "language_clarity": 88,
    "completeness": 76
  },
  "feedback": {
    "strengths": ["Strength 1", "Strength 2"],
    "weaknesses": ["Weakness 1", "Weakness 2"],
    "specific_issues": ["Issue 1", "Issue 2"]
  },
  "suggestions": [
    "Specific improvement suggestion 1",
    "Specific improvement suggestion 2"
  ],
  "curriculum_alignment": "excellent|good|fair|poor",
  "readability_level": "appropriate|too_easy|too_difficult",
  "missing_elements": ["Element 1", "Element 2"]
}

Guidelines:
- Be thorough and specific in evaluation
- Consider cognitive development for Class ${topic.class_level}
- Check alignment with educational standards
- Evaluate teaching effectiveness
- Assess language complexity
- Identify gaps in content coverage
`;

      const response = await openaiService.generateCompletion(validationPrompt, {
        maxTokens: 2000,
        temperature: 0.2
      });

      return JSON.parse(response);
    } catch (error) {
      logger.error('Error in AI validation', {
        service: 'admin-content-validation',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Calculate weighted validation scores
   */
  calculateWeightedScores(scores) {
    let weightedSum = 0;
    let totalWeight = 0;

    for (const [criterion, weight] of Object.entries(this.validationCriteria)) {
      const score = scores[criterion] || 0;
      weightedSum += score * weight.weight;
      totalWeight += weight.weight;
    }

    const overall_score = Math.round(weightedSum / totalWeight);

    return {
      overall_score,
      breakdown: {
        content_accuracy: Math.round(scores.content_accuracy * this.validationCriteria.content_accuracy.weight),
        pedagogical_quality: Math.round(scores.pedagogical_quality * this.validationCriteria.pedagogical_quality.weight),
        age_appropriateness: Math.round(scores.age_appropriateness * this.validationCriteria.age_appropriateness.weight),
        language_clarity: Math.round(scores.language_clarity * this.validationCriteria.language_clarity.weight),
        completeness: Math.round(scores.completeness * this.validationCriteria.completeness.weight)
      }
    };
  }

  /**
   * Determine validation status based on overall score
   */
  determineValidationStatus(overallScore) {
    if (overallScore >= 85) return 'approved';
    if (overallScore >= 70) return 'needs_review';
    return 'rejected';
  }

  /**
   * Calculate overall document validation
   */
  async calculateOverallValidation(document, topicValidations) {
    try {
      const totalTopics = topicValidations.length;
      if (totalTopics === 0) {
        return {
          status: 'pending',
          overall_score: 0,
          breakdown: {}
        };
      }

      // Calculate average scores
      const averageScores = {
        content_accuracy: 0,
        pedagogical_quality: 0,
        age_appropriateness: 0,
        language_clarity: 0,
        completeness: 0
      };

      for (const validation of topicValidations) {
        averageScores.content_accuracy += validation.scores.content_accuracy;
        averageScores.pedagogical_quality += validation.scores.pedagogical_quality;
        averageScores.age_appropriateness += validation.scores.age_appropriateness;
        averageScores.language_clarity += validation.scores.language_clarity;
        averageScores.completeness += validation.scores.completeness;
      }

      // Calculate averages
      for (const criterion in averageScores) {
        averageScores[criterion] = Math.round(averageScores[criterion] / totalTopics);
      }

      // Calculate weighted overall score
      const weightedScores = this.calculateWeightedScores(averageScores);

      // Determine overall status
      const approvedCount = topicValidations.filter(v => v.status === 'approved').length;
      const approvalRate = approvedCount / totalTopics;

      let overallStatus;
      if (approvalRate >= 0.9 && weightedScores.overall_score >= 85) {
        overallStatus = 'approved';
      } else if (approvalRate >= 0.7 && weightedScores.overall_score >= 70) {
        overallStatus = 'needs_review';
      } else {
        overallStatus = 'rejected';
      }

      return {
        status: overallStatus,
        overall_score: weightedScores.overall_score,
        approval_rate: Math.round(approvalRate * 100),
        breakdown: {
          averageScores,
          weightedBreakdown: weightedScores.breakdown,
          topicCounts: {
            total: totalTopics,
            approved: topicValidations.filter(v => v.status === 'approved').length,
            needs_review: topicValidations.filter(v => v.status === 'needs_review').length,
            rejected: topicValidations.filter(v => v.status === 'rejected').length
          }
        }
      };
    } catch (error) {
      logger.error('Error calculating overall validation', {
        service: 'admin-content-validation',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get validation report for document
   */
  async getValidationReport(documentId) {
    try {
      const document = await models.PDFDocument.findByPk(documentId, {
        include: [
          {
            model: models.ExtractedContent,
            as: 'extractedContent',
            include: [{
              model: models.Topic,
              as: 'topics',
              include: [{
                model: models.ContentValidation,
                as: 'validations'
              }]
            }]
          }
        ]
      });

      if (!document) {
        throw new Error('PDF document not found');
      }

      const report = {
        document: {
          id: document.id,
          filename: document.original_name,
          classLevel: document.class_level,
          subject: document.subject,
          validationStatus: document.validation_status,
          qualityScore: document.quality_score
        },
        validation_summary: {
          total_topics: 0,
          approved_topics: 0,
          needs_review_topics: 0,
          rejected_topics: 0,
          average_score: 0
        },
        chapter_breakdown: [],
        detailed_validations: [],
        recommendations: []
      };

      let totalScore = 0;
      let totalTopics = 0;

      for (const content of document.extractedContent) {
        const chapterBreakdown = {
          chapter_number: content.chapter_number,
          chapter_title: content.chapter_title,
          topics: [],
          average_score: 0
        };

        for (const topic of content.topics) {
          totalTopics++;
          const validation = topic.validations[0]; // Most recent validation

          if (validation) {
            totalScore += validation.overall_score;
            
            const topicValidation = {
              topic_id: topic.id,
              topic_title: topic.topic_title,
              validation_status: validation.validation_status,
              overall_score: validation.overall_score,
              scores: {
                accuracy: validation.accuracy_score,
                pedagogical: validation.pedagogical_score,
                age_appropriate: validation.age_appropriateness_score,
                language: validation.language_score,
                completeness: validation.completeness_score
              },
              feedback: validation.feedback_comments,
              suggestions: validation.improvement_suggestions
            };

            chapterBreakdown.topics.push(topicValidation);
            report.detailed_validations.push(topicValidation);

            // Update summary counts
            switch (validation.validation_status) {
              case 'approved':
                report.validation_summary.approved_topics++;
                break;
              case 'needs_review':
                report.validation_summary.needs_review_topics++;
                break;
              case 'rejected':
                report.validation_summary.rejected_topics++;
                break;
            }
          }
        }

        if (chapterBreakdown.topics.length > 0) {
          chapterBreakdown.average_score = Math.round(
            chapterBreakdown.topics.reduce((sum, t) => sum + t.overall_score, 0) / chapterBreakdown.topics.length
          );
        }

        report.chapter_breakdown.push(chapterBreakdown);
      }

      report.validation_summary.total_topics = totalTopics;
      report.validation_summary.average_score = totalTopics > 0 ? Math.round(totalScore / totalTopics) : 0;

      // Generate recommendations
      report.recommendations = this.generateRecommendations(report);

      return report;
    } catch (error) {
      logger.error('Error generating validation report', {
        service: 'admin-content-validation',
        documentId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Generate recommendations based on validation results
   */
  generateRecommendations(report) {
    const recommendations = [];

    const { validation_summary } = report;
    const rejectionRate = validation_summary.rejected_topics / validation_summary.total_topics;
    const reviewRate = validation_summary.needs_review_topics / validation_summary.total_topics;

    if (rejectionRate > 0.3) {
      recommendations.push({
        priority: 'high',
        category: 'content_quality',
        message: 'High rejection rate detected. Review content extraction and AI processing parameters.',
        action: 'Review and reprocess content with improved extraction settings'
      });
    }

    if (reviewRate > 0.4) {
      recommendations.push({
        priority: 'medium',
        category: 'content_review',
        message: 'Many topics require manual review. Consider batch review process.',
        action: 'Schedule content review session with subject matter experts'
      });
    }

    if (validation_summary.average_score < 70) {
      recommendations.push({
        priority: 'high',
        category: 'quality_improvement',
        message: 'Overall content quality is below acceptable threshold.',
        action: 'Improve source material quality or enhance processing algorithms'
      });
    }

    // Chapter-specific recommendations
    for (const chapter of report.chapter_breakdown) {
      if (chapter.average_score < 65) {
        recommendations.push({
          priority: 'medium',
          category: 'chapter_specific',
          message: `Chapter ${chapter.chapter_number}: "${chapter.chapter_title}" has low validation scores.`,
          action: `Review and potentially reprocess Chapter ${chapter.chapter_number}`
        });
      }
    }

    return recommendations;
  }

  /**
   * Approve content for deployment
   */
  async approveContent(validationId, reviewerNotes = null) {
    try {
      const validation = await models.ContentValidation.findByPk(validationId);
      if (!validation) {
        throw new Error('Validation record not found');
      }

      await validation.update({
        validation_status: 'approved',
        reviewer_notes: reviewerNotes,
        approved_at: new Date(),
        approved_by: 'ADMIN_USER' // This should be the actual user ID
      });

      logger.info(`Content approved for validation ${validationId}`, {
        service: 'admin-content-validation',
        validationId
      });

      return validation;
    } catch (error) {
      logger.error('Error approving content', {
        service: 'admin-content-validation',
        validationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Reject content
   */
  async rejectContent(validationId, rejectionReason) {
    try {
      const validation = await models.ContentValidation.findByPk(validationId);
      if (!validation) {
        throw new Error('Validation record not found');
      }

      await validation.update({
        validation_status: 'rejected',
        reviewer_notes: rejectionReason,
        rejected_at: new Date(),
        rejected_by: 'ADMIN_USER' // This should be the actual user ID
      });

      logger.info(`Content rejected for validation ${validationId}`, {
        service: 'admin-content-validation',
        validationId,
        reason: rejectionReason
      });

      return validation;
    } catch (error) {
      logger.error('Error rejecting content', {
        service: 'admin-content-validation',
        validationId,
        error: error.message
      });
      throw error;
    }
  }
}

module.exports = new AdminContentValidationService();

const Joi = require('joi');

// Validation schemas
const schemas = {
  tutorRequest: Joi.object({
    topic: Joi.string().min(3).max(500).required(),
    level: Joi.string().valid('elementary', 'middle', 'high', 'college', 'adult').default('middle'),
    format: Joi.string().valid('explanation', 'summary', 'detailed', 'simple').default('explanation'),
    context: Joi.string().max(2000).optional(),
    curriculumId: Joi.string().optional(),
  }),

  pdfUpload: Joi.object({
    title: Joi.string().min(1).max(200).required(),
    description: Joi.string().max(1000).optional(),
    subject: Joi.string().max(100).optional(),
    level: Joi.string().valid('elementary', 'middle', 'high', 'college', 'adult').default('middle'),
  }),

  searchQuery: Joi.object({
    query: Joi.string().min(3).max(200).required(),
    limit: Joi.number().integer().min(1).max(20).default(5),
    threshold: Joi.number().min(0).max(1).default(0.7),
  }),

  curriculumQuery: Joi.object({
    subject: Joi.string().max(100).optional(),
    level: Joi.string().valid('elementary', 'middle', 'high', 'college', 'adult').optional(),
    limit: Joi.number().integer().min(1).max(50).default(10),
    offset: Joi.number().integer().min(0).default(0),
  }),
};

// Validation middleware factory
const validate = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        details: errors,
      });
    }

    req.body = value;
    next();
  };
};

// Query parameter validation
const validateQuery = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return res.status(400).json({
        success: false,
        error: 'Query Validation Error',
        details: errors,
      });
    }

    req.query = value;
    next();
  };
};

module.exports = {
  schemas,
  validate,
  validateQuery,
};

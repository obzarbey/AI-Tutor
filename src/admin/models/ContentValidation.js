const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ContentValidation = sequelize.define('ContentValidation', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    content_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    content_type: {
      type: DataTypes.ENUM('pdf_document', 'extracted_content', 'topic', 'ai_knowledge'),
      allowNull: false
    },
    reviewer_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    reviewer_name: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    validation_status: {
      type: DataTypes.ENUM('pending', 'in_review', 'approved', 'rejected', 'needs_revision'),
      allowNull: false,
      defaultValue: 'pending'
    },
    quality_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 10
      }
    },
    accuracy_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 10
      }
    },
    completeness_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 10
      }
    },
    clarity_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 10
      }
    },
    overall_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 10
      }
    },
    feedback: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    specific_issues: {
      type: DataTypes.JSON,
      allowNull: true
    },
    suggested_improvements: {
      type: DataTypes.JSON,
      allowNull: true
    },
    validation_criteria: {
      type: DataTypes.JSON,
      allowNull: true
    },
    review_notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    review_started_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'content_validation',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        fields: ['content_id', 'content_type']
      },
      {
        fields: ['validation_status']
      },
      {
        fields: ['reviewer_id']
      }
    ]
  });

  return ContentValidation;
};

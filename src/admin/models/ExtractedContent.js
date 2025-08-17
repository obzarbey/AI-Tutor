const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const ExtractedContent = sequelize.define('ExtractedContent', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    pdf_document_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'pdf_documents',
        key: 'id'
      }
    },
    chapter_number: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    chapter_title: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    page_start: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    page_end: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    content_type: {
      type: DataTypes.ENUM('chapter_heading', 'topic_content', 'example', 'exercise', 'image_description', 'table', 'diagram'),
      allowNull: false
    },
    raw_content: {
      type: DataTypes.TEXT('long'),
      allowNull: false
    },
    processed_content: {
      type: DataTypes.TEXT('long'),
      allowNull: true
    },
    ai_description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    learning_objectives: {
      type: DataTypes.JSON,
      allowNull: true
    },
    key_concepts: {
      type: DataTypes.JSON,
      allowNull: true
    },
    examples: {
      type: DataTypes.JSON,
      allowNull: true
    },
    difficulty_level: {
      type: DataTypes.ENUM('easy', 'medium', 'hard'),
      allowNull: true
    },
    estimated_time_minutes: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    confidence_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 1
      }
    },
    visual_elements: {
      type: DataTypes.JSON,
      allowNull: true
    },
    prerequisites: {
      type: DataTypes.JSON,
      allowNull: true
    },
    related_topics: {
      type: DataTypes.JSON,
      allowNull: true
    },
    validation_status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected', 'needs_revision'),
      allowNull: false,
      defaultValue: 'pending'
    },
    validation_feedback: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    validated_at: {
      type: DataTypes.DATE,
      allowNull: true
    }
  }, {
    tableName: 'extracted_content',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return ExtractedContent;
};

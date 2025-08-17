const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const PDFDocument = sequelize.define('PDFDocument', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    filename: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    original_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    file_path: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    file_size: {
      type: DataTypes.BIGINT,
      allowNull: false
    },
    class_level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1,
        max: 12
      }
    },
    subject: {
      type: DataTypes.ENUM('Mathematics', 'Science', 'English', 'Social Studies', 'Hindi', 'Physics', 'Chemistry', 'Biology', 'History', 'Geography', 'Civics', 'Economics'),
      allowNull: false
    },
    curriculum_board: {
      type: DataTypes.ENUM('NCERT', 'CBSE', 'ICSE', 'State', 'Other'),
      allowNull: false,
      defaultValue: 'NCERT'
    },
    processing_status: {
      type: DataTypes.ENUM('uploaded', 'processing', 'extracting', 'analyzing', 'generating_topics', 'training_ai', 'completed', 'failed'),
      allowNull: false,
      defaultValue: 'uploaded'
    },
    ai_confidence_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 1
      }
    },
    total_pages: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    processed_pages: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0
    },
    chapters_extracted: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0
    },
    topics_generated: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0
    },
    validation_status: {
      type: DataTypes.ENUM('pending', 'reviewing', 'approved', 'rejected', 'needs_revision'),
      allowNull: false,
      defaultValue: 'pending'
    },
    error_message: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    processing_log: {
      type: DataTypes.JSON,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    processed_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    approved_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    deployed_at: {
      type: DataTypes.DATE,
      allowNull: true
    }
  }, {
    tableName: 'pdf_documents',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return PDFDocument;
};

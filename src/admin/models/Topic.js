const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Topic = sequelize.define('Topic', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    extracted_content_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'extracted_content',
        key: 'id'
      }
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
      type: DataTypes.STRING(100),
      allowNull: false
    },
    chapter_number: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    chapter_title: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    topic_number: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    topic_title: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    topic_content: {
      type: DataTypes.TEXT('long'),
      allowNull: false
    },
    learning_objectives: {
      type: DataTypes.JSON,
      allowNull: false
    },
    key_concepts: {
      type: DataTypes.JSON,
      allowNull: false
    },
    examples: {
      type: DataTypes.JSON,
      allowNull: true
    },
    practice_questions: {
      type: DataTypes.JSON,
      allowNull: true
    },
    difficulty_level: {
      type: DataTypes.ENUM('easy', 'medium', 'hard'),
      allowNull: false,
      defaultValue: 'medium'
    },
    estimated_time_minutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 30
    },
    page_references: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    visual_aids: {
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
    teaching_notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    common_mistakes: {
      type: DataTypes.JSON,
      allowNull: true
    },
    assessment_criteria: {
      type: DataTypes.JSON,
      allowNull: true
    },
    is_published: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    published_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'topics',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        fields: ['class_level', 'subject']
      },
      {
        fields: ['chapter_number', 'topic_number']
      },
      {
        fields: ['is_published']
      }
    ]
  });

  return Topic;
};

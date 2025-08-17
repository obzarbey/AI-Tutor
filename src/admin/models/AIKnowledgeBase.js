const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AIKnowledgeBase = sequelize.define('AIKnowledgeBase', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    topic_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'topics',
        key: 'id'
      }
    },
    knowledge_chunk: {
      type: DataTypes.TEXT('long'),
      allowNull: false
    },
    chunk_type: {
      type: DataTypes.ENUM('concept_explanation', 'example', 'formula', 'definition', 'procedure', 'fact'),
      allowNull: false
    },
    embeddings: {
      type: DataTypes.JSON,
      allowNull: true
    },
    vector_id: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    confidence_score: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 1.0,
      validate: {
        min: 0,
        max: 1
      }
    },
    teaching_context: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    related_chunks: {
      type: DataTypes.JSON,
      allowNull: true
    },
    usage_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    effectiveness_score: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: 0,
        max: 1
      }
    },
    last_used_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    last_updated: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'ai_knowledge_base',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'last_updated',
    indexes: [
      {
        fields: ['topic_id']
      },
      {
        fields: ['chunk_type']
      },
      {
        fields: ['confidence_score']
      },
      {
        fields: ['vector_id']
      }
    ]
  });

  return AIKnowledgeBase;
};

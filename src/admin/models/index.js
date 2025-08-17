const { Sequelize } = require('sequelize');
const config = require('../../config');

// Initialize Sequelize with database configuration
const sequelize = new Sequelize(
  process.env.DB_NAME || 'ai_tutor_admin',
  process.env.DB_USER || 'root',
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || 'localhost',
    dialect: process.env.DB_DIALECT || 'mysql',
    port: process.env.DB_PORT || 3306,
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

// Import models
const PDFDocument = require('./PDFDocument')(sequelize);
const ExtractedContent = require('./ExtractedContent')(sequelize);
const Topic = require('./Topic')(sequelize);
const AIKnowledgeBase = require('./AIKnowledgeBase')(sequelize);
const ContentValidation = require('./ContentValidation')(sequelize);

// Define associations
PDFDocument.hasMany(ExtractedContent, {
  foreignKey: 'pdf_document_id',
  as: 'extractedContent'
});

ExtractedContent.belongsTo(PDFDocument, {
  foreignKey: 'pdf_document_id',
  as: 'pdfDocument'
});

ExtractedContent.hasMany(Topic, {
  foreignKey: 'extracted_content_id',
  as: 'topics'
});

Topic.belongsTo(ExtractedContent, {
  foreignKey: 'extracted_content_id',
  as: 'extractedContent'
});

Topic.hasMany(AIKnowledgeBase, {
  foreignKey: 'topic_id',
  as: 'knowledgeChunks'
});

AIKnowledgeBase.belongsTo(Topic, {
  foreignKey: 'topic_id',
  as: 'topic'
});

// Content validation associations (polymorphic)
PDFDocument.hasMany(ContentValidation, {
  foreignKey: 'content_id',
  constraints: false,
  scope: {
    content_type: 'pdf_document'
  },
  as: 'validations'
});

ExtractedContent.hasMany(ContentValidation, {
  foreignKey: 'content_id',
  constraints: false,
  scope: {
    content_type: 'extracted_content'
  },
  as: 'validations'
});

Topic.hasMany(ContentValidation, {
  foreignKey: 'content_id',
  constraints: false,
  scope: {
    content_type: 'topic'
  },
  as: 'validations'
});

AIKnowledgeBase.hasMany(ContentValidation, {
  foreignKey: 'content_id',
  constraints: false,
  scope: {
    content_type: 'ai_knowledge'
  },
  as: 'validations'
});

// Initialize database
const initDatabase = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Admin Database connection established successfully.');
    
    // Sync database in development
    if (process.env.NODE_ENV === 'development') {
      await sequelize.sync({ alter: true });
      console.log('✅ Admin Database synchronized successfully.');
    }
  } catch (error) {
    console.error('❌ Unable to connect to admin database:', error);
    throw error;
  }
};

module.exports = {
  sequelize,
  initDatabase,
  models: {
    PDFDocument,
    ExtractedContent,
    Topic,
    AIKnowledgeBase,
    ContentValidation
  }
};

const { Sequelize } = require('sequelize');
const { models, sequelize } = require('../src/admin/models');
const logger = require('../src/utils/logger');

async function initializeDatabase() {
  try {
    logger.info('Starting database initialization for Admin Platform...');

    // Test database connection
    await sequelize.authenticate();
    logger.info('Database connection established successfully.');

    // Create all tables
    await sequelize.sync({ force: false, alter: true });
    logger.info('Database tables synchronized successfully.');

    // Create any necessary indexes
    await createIndexes();

    // Seed initial data if needed
    await seedInitialData();

    logger.info('✅ Database initialization completed successfully!');
    process.exit(0);
  } catch (error) {
    logger.error('❌ Database initialization failed:', error);
    process.exit(1);
  }
}

async function createIndexes() {
  try {
    logger.info('Creating database indexes...');

    // Create indexes for frequently queried columns
    const queries = [
      // PDFDocument indexes
      `CREATE INDEX IF NOT EXISTS idx_pdf_class_subject ON pdf_documents(class_level, subject);`,
      `CREATE INDEX IF NOT EXISTS idx_pdf_status ON pdf_documents(processing_status);`,
      `CREATE INDEX IF NOT EXISTS idx_pdf_validation ON pdf_documents(validation_status);`,
      
      // ExtractedContent indexes
      `CREATE INDEX IF NOT EXISTS idx_content_pdf_id ON extracted_contents(pdf_document_id);`,
      `CREATE INDEX IF NOT EXISTS idx_content_chapter ON extracted_contents(chapter_number);`,
      
      // Topic indexes
      `CREATE INDEX IF NOT EXISTS idx_topic_content_id ON topics(extracted_content_id);`,
      `CREATE INDEX IF NOT EXISTS idx_topic_class_subject ON topics(class_level, subject);`,
      `CREATE INDEX IF NOT EXISTS idx_topic_difficulty ON topics(difficulty_level);`,
      
      // ContentValidation indexes
      `CREATE INDEX IF NOT EXISTS idx_validation_topic ON content_validations(topic_id);`,
      `CREATE INDEX IF NOT EXISTS idx_validation_status ON content_validations(validation_status);`,
      `CREATE INDEX IF NOT EXISTS idx_validation_score ON content_validations(overall_score);`,
      
      // AIKnowledgeBase indexes
      `CREATE INDEX IF NOT EXISTS idx_knowledge_topic ON ai_knowledge_bases(topic_id);`,
      `CREATE INDEX IF NOT EXISTS idx_knowledge_type ON ai_knowledge_bases(chunk_type);`,
      `CREATE INDEX IF NOT EXISTS idx_knowledge_confidence ON ai_knowledge_bases(confidence_score);`
    ];

    for (const query of queries) {
      await sequelize.query(query);
    }

    logger.info('Database indexes created successfully.');
  } catch (error) {
    logger.warn('Warning: Some indexes might already exist or failed to create:', error.message);
  }
}

async function seedInitialData() {
  try {
    logger.info('Checking for initial data...');

    // Check if we already have any data
    const documentCount = await models.PDFDocument.count();
    
    if (documentCount === 0) {
      logger.info('No existing data found. Database is ready for content upload.');
    } else {
      logger.info(`Found ${documentCount} existing documents in database.`);
    }

    // Create any necessary default configurations here if needed
    logger.info('Initial data check completed.');
  } catch (error) {
    logger.error('Error during initial data seeding:', error);
    throw error;
  }
}

// Function to check database status
async function checkDatabaseStatus() {
  try {
    logger.info('Checking database status...');

    const stats = {
      documents: await models.PDFDocument.count(),
      extractedContent: await models.ExtractedContent.count(),
      topics: await models.Topic.count(),
      validations: await models.ContentValidation.count(),
      knowledgeBase: await models.AIKnowledgeBase.count()
    };

    const statusByProcessing = await models.PDFDocument.findAll({
      attributes: [
        'processing_status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['processing_status'],
      raw: true
    });

    const statusByValidation = await models.PDFDocument.findAll({
      attributes: [
        'validation_status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['validation_status'],
      raw: true
    });

    logger.info('📊 Database Status:');
    logger.info(`  📚 Documents: ${stats.documents}`);
    logger.info(`  📄 Extracted Content: ${stats.extractedContent}`);
    logger.info(`  📝 Topics: ${stats.topics}`);
    logger.info(`  ✅ Validations: ${stats.validations}`);
    logger.info(`  🧠 Knowledge Base Entries: ${stats.knowledgeBase}`);
    
    logger.info('📈 Processing Status:');
    statusByProcessing.forEach(status => {
      logger.info(`  ${status.processing_status}: ${status.count}`);
    });

    logger.info('✅ Validation Status:');
    statusByValidation.forEach(status => {
      logger.info(`  ${status.validation_status || 'null'}: ${status.count}`);
    });

    return stats;
  } catch (error) {
    logger.error('Error checking database status:', error);
    throw error;
  }
}

// Handle command line arguments
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case 'init':
    initializeDatabase();
    break;
  case 'status':
    checkDatabaseStatus().then(() => process.exit(0)).catch(() => process.exit(1));
    break;
  case 'reset':
    logger.warn('⚠️  RESET command will DROP ALL TABLES!');
    setTimeout(async () => {
      try {
        await sequelize.drop();
        logger.info('All tables dropped.');
        await initializeDatabase();
      } catch (error) {
        logger.error('Reset failed:', error);
        process.exit(1);
      }
    }, 3000);
    break;
  default:
    console.log(`
🚀 AI Tutor Admin Platform Database Management

Usage:
  node scripts/database-init.js <command>

Commands:
  init    - Initialize database tables and indexes
  status  - Check current database status
  reset   - ⚠️  DROP ALL TABLES and reinitialize (DANGEROUS!)

Examples:
  node scripts/database-init.js init
  node scripts/database-init.js status
  node scripts/database-init.js reset
`);
    process.exit(0);
}

module.exports = {
  initializeDatabase,
  checkDatabaseStatus,
  createIndexes,
  seedInitialData
};

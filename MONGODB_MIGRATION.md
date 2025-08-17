# MongoDB Migration Guide

## Overview

This document provides complete instructions for migrating the AI Tutor application from MySQL/Sequelize to MongoDB/Mongoose for enhanced scalability and flexibility.

## 🗄️ Database Architecture Comparison

### MySQL Structure (Legacy)
- **Relational database** with foreign key constraints
- **Sequelize ORM** for database operations
- **Fixed schema** with predefined relationships
- **ACID transactions** for data consistency

### MongoDB Structure (New)
- **Document database** with flexible schemas
- **Mongoose ODM** for data modeling
- **Embedded documents** and arrays for complex data
- **Horizontal scaling** capabilities

## 📁 File Structure

```
backend/
├── src/
│   ├── admin/
│   │   ├── models/
│   │   │   ├── mongodb/               # New MongoDB models
│   │   │   │   ├── PDFDocument.js     # Enhanced PDF document model
│   │   │   │   ├── ExtractedContent.js # Chapter content model
│   │   │   │   ├── Topic.js           # Learning topic model
│   │   │   │   ├── ContentValidation.js # Quality validation model
│   │   │   │   ├── AIKnowledgeBase.js # AI knowledge storage
│   │   │   │   ├── connection.js      # MongoDB connection
│   │   │   │   └── index.js           # Model orchestration
│   │   │   └── [existing MySQL models] # Legacy models
│   │   ├── services/
│   │   │   ├── PDFProcessingServiceMongo.js    # MongoDB PDF service
│   │   │   ├── ContentValidationServiceMongo.js # MongoDB validation
│   │   │   └── [existing services]     # Legacy services
│   │   ├── controllers/
│   │   │   ├── AdminContentControllerMongo.js  # MongoDB admin API
│   │   │   ├── StudentContentControllerMongo.js # MongoDB student API
│   │   │   └── [existing controllers]  # Legacy controllers
│   │   └── routes/
│   │       ├── adminRoutesMongo.js     # MongoDB admin routes
│   │       ├── studentRoutesMongo.js   # MongoDB student routes
│   │       └── [existing routes]       # Legacy routes
│   └── utils/
│       └── migrationUtility.js         # Data migration tool
├── tests/
│   └── testMongoAPI.js                 # MongoDB API testing
├── server-mongo.js                     # Enhanced server with MongoDB
└── package.json                        # Updated dependencies
```

## 🚀 Quick Start

### 1. Install Dependencies

The following packages have been added:
```bash
npm install mongoose@^8.17.1
```

### 2. Environment Configuration

Add MongoDB connection string to your `.env` file:
```env
# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/ai_tutor_admin

# Optional: MongoDB Atlas (Cloud)
# MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/ai_tutor_admin

# Existing MySQL configuration (for migration)
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=ai_tutor_admin
```

### 3. Start MongoDB Server

**Local MongoDB:**
```bash
# Install MongoDB Community Edition
# https://docs.mongodb.com/manual/installation/

# Start MongoDB service
mongod --dbpath /data/db
```

**MongoDB Atlas (Cloud):**
1. Create account at [MongoDB Atlas](https://cloud.mongodb.com)
2. Create cluster and get connection string
3. Update `MONGODB_URI` in `.env`

### 4. Start the Enhanced Server

```bash
# Start server with both MySQL and MongoDB support
node server-mongo.js

# Or use nodemon for development
nodemon server-mongo.js
```

## 📊 Data Migration

### Migration Process

1. **Preparation**
   ```bash
   # Backup existing MySQL data
   mysqldump -u root -p ai_tutor_admin > backup.sql
   ```

2. **Dry Run Migration**
   ```javascript
   const migrationUtility = require('./src/utils/migrationUtility');
   
   // Test migration without actually moving data
   const stats = await migrationUtility.migrateAll({ dryRun: true });
   console.log('Migration preview:', stats);
   ```

3. **Execute Migration**
   ```javascript
   // Migrate all data from MySQL to MongoDB
   const stats = await migrationUtility.migrateAll({ 
     dryRun: false, 
     batchSize: 100 
   });
   console.log('Migration completed:', stats);
   ```

### Migration Features

- ✅ **Batch Processing** - Processes data in configurable batches
- ✅ **Error Handling** - Continues on individual failures, logs issues
- ✅ **Data Mapping** - Converts MySQL relations to MongoDB documents
- ✅ **Integrity Verification** - Validates data consistency after migration
- ✅ **Progress Tracking** - Real-time migration progress reporting

## 🔌 API Endpoints

### Admin Platform (MongoDB)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/admin/mongo/documents/upload` | Upload PDF document |
| `POST` | `/api/admin/mongo/documents/:id/process` | Process uploaded PDF |
| `GET` | `/api/admin/mongo/documents/:id/status` | Get processing status |
| `GET` | `/api/admin/mongo/documents` | List all documents |
| `GET` | `/api/admin/mongo/documents/:id` | Get document details |
| `POST` | `/api/admin/mongo/documents/:id/validate` | Validate content |
| `PUT` | `/api/admin/mongo/validations/:id/status` | Update validation |
| `DELETE` | `/api/admin/mongo/documents/:id` | Delete document |
| `GET` | `/api/admin/mongo/analytics/dashboard` | Dashboard analytics |

### Student Platform (MongoDB)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/student/mongo/content/available` | Available content |
| `GET` | `/api/student/mongo/content/:class/:subject/chapters` | Get chapters |
| `GET` | `/api/student/mongo/content/:class/:subject/chapters/:chapter/topics` | Get topics |
| `GET` | `/api/student/mongo/topics/:id` | Topic details |
| `GET` | `/api/student/mongo/search` | Search content |
| `POST` | `/api/student/mongo/tutor/ask` | AI tutor chat |
| `GET` | `/api/student/mongo/recommendations/study` | Study recommendations |

## 🧪 Testing

### Run API Tests

```bash
# Test all MongoDB endpoints
node tests/testMongoAPI.js

# Test with custom base URL
TEST_BASE_URL=http://localhost:3000 node tests/testMongoAPI.js
```

### Test Coverage

- ✅ Health check endpoints
- ✅ Admin document management
- ✅ Content validation workflow
- ✅ Student content access
- ✅ Search functionality
- ✅ AI tutor integration
- ✅ Study recommendations

## 🔄 Dual Database Support

The application now supports both MySQL and MongoDB simultaneously:

### MySQL Endpoints (Legacy)
- `/api/admin/*` - Original admin functionality
- `/api/student/*` - Original student functionality

### MongoDB Endpoints (Enhanced)
- `/api/admin/mongo/*` - Enhanced admin functionality
- `/api/student/mongo/*` - Enhanced student functionality

This allows for **gradual migration** and **A/B testing** between database systems.

## 📈 Enhanced Features in MongoDB

### 1. Document Flexibility
```javascript
// MongoDB supports complex nested structures
{
  topicContent: "...",
  examples: [
    {
      title: "Example 1",
      content: "...",
      difficulty: "medium",
      media: {
        images: ["url1", "url2"],
        videos: ["url3"]
      }
    }
  ],
  practiceQuestions: [...]
}
```

### 2. Advanced Indexing
```javascript
// Automatic indexing for better performance
schema.index({ classLevel: 1, subject: 1 });
schema.index({ 'embeddings.vector': '2dsphere' });
schema.index({ 'metadata.keywords': 'text' });
```

### 3. Virtual Relationships
```javascript
// Dynamic relationship resolution
PDFDocumentSchema.virtual('extractedContent', {
  ref: 'ExtractedContent',
  localField: '_id',
  foreignField: 'pdfDocumentId'
});
```

### 4. Middleware & Hooks
```javascript
// Automatic timestamp and validation
schema.pre('save', function(next) {
  this.updatedAt = new Date();
  this.calculateQualityScore();
  next();
});
```

## 🚨 Common Issues & Solutions

### 1. Connection Issues
```bash
# Check MongoDB service
mongo --eval "db.adminCommand('ismaster')"

# Check connection string
echo $MONGODB_URI
```

### 2. Migration Errors
```javascript
// Check logs for specific errors
tail -f logs/migration.log

// Restart partial migration
await migrationUtility.migrateTopics(50); // Just topics
```

### 3. Performance Issues
```javascript
// Add database indexes
await mongoose.connection.db.collection('topics')
  .createIndex({ classLevel: 1, subject: 1 });
```

### 4. Memory Issues
```javascript
// Increase batch size limits
const stats = await migrationUtility.migrateAll({ 
  batchSize: 50  // Reduce batch size
});
```

## 🔐 Security Considerations

### 1. Database Security
```javascript
// Use authentication in production
MONGODB_URI=mongodb://username:password@host:port/database

// Enable SSL/TLS
MONGODB_URI=mongodb://host:port/database?ssl=true
```

### 2. Data Validation
```javascript
// Mongoose schema validation
const schema = new Schema({
  classLevel: {
    type: Number,
    required: true,
    min: 1,
    max: 12
  }
});
```

### 3. Access Control
```javascript
// Role-based access control
const adminRoutes = require('./adminRoutesMongo');
app.use('/api/admin/mongo', authenticateAdmin, adminRoutes);
```

## 📊 Performance Monitoring

### Key Metrics to Monitor

1. **Database Performance**
   - Query execution time
   - Index usage
   - Memory consumption

2. **API Response Times**
   - Average response time per endpoint
   - 95th percentile response times
   - Error rates

3. **Migration Progress**
   - Records migrated per minute
   - Error rate during migration
   - Data integrity checks

### Monitoring Tools

```javascript
// Built-in health check
GET /health

// Returns MongoDB status:
{
  "databases": {
    "mongodb": {
      "isConnected": true,
      "readyState": 1,
      "host": "localhost",
      "port": 27017
    }
  }
}
```

## 🗂️ Backup & Recovery

### 1. MongoDB Backup
```bash
# Create backup
mongodump --uri="mongodb://localhost:27017/ai_tutor_admin" --out=/backup/

# Restore backup
mongorestore --uri="mongodb://localhost:27017/ai_tutor_admin" /backup/ai_tutor_admin/
```

### 2. Migration Rollback
```javascript
// If migration fails, rollback to MySQL
// Keep original MySQL data until MongoDB is stable
// Use dual endpoints to switch traffic back
```

## 🎯 Next Steps

1. **Complete Migration Testing**
   - Run comprehensive test suite
   - Validate all API endpoints
   - Performance benchmarking

2. **Production Deployment**
   - Set up MongoDB Atlas cluster
   - Configure production environment
   - Monitor performance metrics

3. **Legacy System Retirement**
   - After successful MongoDB deployment
   - Gradually deprecate MySQL endpoints
   - Remove legacy code

## 📞 Support

For issues with the MongoDB migration:

1. Check the logs in `logs/` directory
2. Run the test suite: `node tests/testMongoAPI.js`
3. Review MongoDB connection status: `GET /health`
4. Consult the migration utility logs for data transfer issues

## 📚 Additional Resources

- [MongoDB Documentation](https://docs.mongodb.com/)
- [Mongoose Documentation](https://mongoosejs.com/)
- [MongoDB Atlas](https://cloud.mongodb.com/)
- [MongoDB Best Practices](https://docs.mongodb.com/manual/administration/production-notes/)

---

*This migration enhances the AI Tutor platform with modern NoSQL capabilities while maintaining backward compatibility with the existing MySQL system.*

# AI Tutor Admin Platform

Professional content management platform for AI Tutor system with comprehensive PDF processing, content validation, and AI training capabilities.

## Overview

The AI Tutor Admin Platform is designed for educational content managers, curriculum developers, and administrators who need to:

- Upload and process educational PDF textbooks
- Extract structured learning content using AI
- Validate content quality and accuracy
- Train AI systems with validated educational material
- Deploy approved content to student applications

## Architecture

### Two-Platform System

1. **Professional Admin Platform** (`/api/admin`) - Backend content management
2. **Student Learning Platform** (`/api/student`) - Simplified content consumption

### Key Components

- **PDF Processing Pipeline**: Automated extraction and structuring of educational content
- **AI Training Center**: Knowledge base creation with vector embeddings
- **Content Validation System**: Quality control with automated and manual review
- **Deployment Pipeline**: Controlled release of validated content to students

## Database Schema

### Core Models

```
PDFDocument
├── ExtractedContent (1:many)
│   └── Topic (1:many)
│       ├── ContentValidation (1:many)
│       └── AIKnowledgeBase (1:many)
```

### Model Details

- **PDFDocument**: Curriculum file management with processing workflow
- **ExtractedContent**: Chapter-level content extraction and organization
- **Topic**: Individual learning units with detailed content
- **ContentValidation**: Quality assurance and approval workflow
- **AIKnowledgeBase**: Vector embeddings for AI training and search

## API Endpoints

### Admin Platform (`/api/admin`)

#### PDF Management
- `POST /upload-pdf` - Upload curriculum PDF with metadata
- `POST /process-pdf/:documentId` - Start AI processing pipeline
- `GET /processing-status/:documentId` - Check processing progress
- `GET /documents` - List all uploaded documents with filters
- `GET /documents/:documentId` - Get detailed document information
- `DELETE /documents/:documentId` - Remove document and related data

#### Content Validation
- `POST /validate-content/:documentId` - Run content validation
- `GET /validation-report/:documentId` - Get comprehensive validation report
- `POST /approve-topic/:validationId` - Approve topic for deployment
- `POST /reject-topic/:validationId` - Reject topic with feedback

#### Dashboard
- `GET /dashboard/stats` - Get admin dashboard statistics

### Student Platform (`/api/student`)

#### Content Discovery
- `GET /subjects/:classLevel` - Get available subjects for class
- `GET /chapters/:classLevel/:subject` - Get chapters for subject
- `GET /topics/chapter/:chapterId` - Get topics in chapter

#### Learning Content
- `GET /topic/:topicId` - Get detailed topic content for learning
- `GET /topic/:topicId/knowledge` - Get AI knowledge base for topic

#### Search & Navigation
- `GET /search/topics` - Search topics across content
- `GET /learning-path/:classLevel/:subject` - Get structured learning path

## Processing Workflow

### 1. PDF Upload
```javascript
// Upload PDF with metadata
POST /api/admin/upload-pdf
Content-Type: multipart/form-data

{
  pdf: <file>,
  classLevel: 10,
  subject: "Mathematics",
  curriculumBoard: "NCERT"
}
```

### 2. AI Processing Pipeline
```javascript
// Start processing
POST /api/admin/process-pdf/123

// Processing steps:
// 1. Text extraction from PDF
// 2. AI content analysis and chapter identification
// 3. Structured content extraction
// 4. Topic generation with learning objectives
// 5. AI knowledge base creation
// 6. Quality assessment and scoring
```

### 3. Content Validation
```javascript
// Validate processed content
POST /api/admin/validate-content/123

// Validation criteria:
// - Content accuracy (30%)
// - Pedagogical quality (25%)
// - Age appropriateness (20%)
// - Language clarity (15%)
// - Completeness (10%)
```

### 4. Approval & Deployment
```javascript
// Approve high-quality topics
POST /api/admin/approve-topic/456
{
  "reviewerNotes": "Excellent content quality, approved for deployment"
}

// Content becomes available in student platform
GET /api/student/topic/456
```

## Content Quality Control

### Automated Validation

- **AI-Powered Assessment**: Content accuracy, pedagogical quality, age-appropriateness
- **Scoring System**: Weighted criteria with overall quality scores
- **Automatic Status Assignment**: 
  - Score ≥85: `approved`
  - Score ≥70: `needs_review` 
  - Score <70: `rejected`

### Manual Review Process

- **Expert Review**: Subject matter experts can review flagged content
- **Feedback System**: Detailed comments and improvement suggestions
- **Approval Workflow**: Multi-stage review with audit trail

### Quality Metrics

- **Content Accuracy**: Factual correctness and curriculum alignment
- **Pedagogical Quality**: Educational effectiveness and methodology
- **Age Appropriateness**: Cognitive level and developmental suitability
- **Language Clarity**: Comprehensible explanations and terminology
- **Completeness**: Coverage of learning objectives

## Database Setup

### Initialize Database
```bash
# Install dependencies
npm install

# Initialize database tables
node scripts/database-init.js init

# Check database status
node scripts/database-init.js status

# Reset database (DANGER: drops all data)
node scripts/database-init.js reset
```

### Environment Variables
```env
# Database
DB_HOST=localhost
DB_PORT=3306
DB_NAME=ai_tutor_admin
DB_USER=your_username
DB_PASSWORD=your_password

# AI Services
OPENAI_API_KEY=your_openai_key
PINECONE_API_KEY=your_pinecone_key
PINECONE_INDEX_NAME=ai-tutor-knowledge

# File Storage
UPLOAD_DIR=./uploads
```

## Usage Examples

### Upload and Process Textbook

```javascript
// 1. Upload PDF
const formData = new FormData();
formData.append('pdf', pdfFile);
formData.append('classLevel', '10');
formData.append('subject', 'Mathematics');

const uploadResponse = await fetch('/api/admin/upload-pdf', {
  method: 'POST',
  body: formData
});

const { data: { documentId } } = await uploadResponse.json();

// 2. Start processing
await fetch(`/api/admin/process-pdf/${documentId}`, {
  method: 'POST'
});

// 3. Monitor progress
const statusResponse = await fetch(`/api/admin/processing-status/${documentId}`);
const status = await statusResponse.json();

// 4. Get validation report
const reportResponse = await fetch(`/api/admin/validation-report/${documentId}`);
const report = await reportResponse.json();
```

### Student Content Access

```javascript
// 1. Get available subjects
const subjectsResponse = await fetch('/api/student/subjects/10');
const subjects = await subjectsResponse.json();

// 2. Get chapters
const chaptersResponse = await fetch('/api/student/chapters/10/Mathematics');
const chapters = await chaptersResponse.json();

// 3. Get topic content
const topicResponse = await fetch('/api/student/topic/123');
const topicContent = await topicResponse.json();

// 4. Search topics
const searchResponse = await fetch('/api/student/search/topics?query=algebra&classLevel=10');
const searchResults = await searchResponse.json();
```

## Monitoring & Analytics

### Dashboard Metrics

- **Document Processing**: Upload rates, processing success/failure
- **Content Quality**: Validation scores, approval rates
- **System Performance**: Processing times, API response times
- **Usage Analytics**: Student engagement, popular content

### Logging

- **Processing Logs**: Detailed PDF processing pipeline logs
- **Validation Logs**: Content quality assessment records
- **API Logs**: Request/response logging with performance metrics
- **Error Logs**: Comprehensive error tracking and debugging

## Security Considerations

### File Upload Security
- PDF validation and sanitization
- File size limits (50MB)
- Virus scanning (recommended)
- Secure file storage

### Content Validation
- Input sanitization for all text content
- SQL injection prevention
- XSS protection for stored content

### Access Control
- Admin authentication and authorization
- Role-based content management
- Audit trails for all admin actions

## Deployment

### Production Setup

1. **Database Configuration**: MySQL with proper indexes
2. **File Storage**: Cloud storage integration (AWS S3, etc.)
3. **API Rate Limiting**: Protect against abuse
4. **Monitoring**: Application performance monitoring
5. **Backup Strategy**: Regular database and file backups

### Scaling Considerations

- **Horizontal Scaling**: Multiple server instances
- **Database Optimization**: Read replicas, connection pooling
- **Caching Strategy**: Redis for frequently accessed content
- **CDN Integration**: Static content delivery optimization

## Support

For technical support or questions about the Admin Platform:

1. Check the API documentation
2. Review processing logs for error details
3. Monitor dashboard metrics for system health
4. Contact the development team for assistance

---

*AI Tutor Admin Platform - Professional content management for educational AI systems*

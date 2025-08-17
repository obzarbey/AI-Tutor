# AI Tutor Backend - Production Deployment

## Overview
This document guides you through deploying the AI Tutor backend to production using MongoDB Atlas and various cloud platforms.

## 🌐 MongoDB Atlas Setup

### 1. Create MongoDB Atlas Account
1. Go to [MongoDB Atlas](https://cloud.mongodb.com)
2. Sign up for a free account
3. Create a new project called "AI Tutor"

### 2. Create Cluster
1. Click "Build a Database"
2. Choose "FREE" shared cluster
3. Select your preferred cloud provider and region
4. Name your cluster (e.g., "ai-tutor-cluster")
5. Click "Create Cluster"

### 3. Configure Database Access
1. Go to "Database Access" in the left sidebar
2. Click "Add New Database User"
3. Choose "Password" authentication
4. Username: `ai-tutor-admin`
5. Generate a secure password and save it
6. Database User Privileges: "Read and write to any database"
7. Click "Add User"

### 4. Configure Network Access
1. Go to "Network Access" in the left sidebar
2. Click "Add IP Address"
3. For development: Click "Add Current IP Address"
4. For production: Click "Allow Access from Anywhere" (0.0.0.0/0)
   - ⚠️ **Note**: For production, restrict to your server's IP addresses
5. Click "Confirm"

### 5. Get Connection String
1. Go to "Clusters" and click "Connect"
2. Choose "Connect your application"
3. Driver: Node.js, Version: 4.1 or later
4. Copy the connection string:
   ```
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
5. Replace `<username>` and `<password>` with your credentials
6. Add database name: `ai_tutor_admin`

## 🚀 Deployment Options

### Option 1: Railway (Recommended)
Railway is simple and cost-effective for Node.js applications.

#### Setup Railway Deployment:
1. Install Railway CLI:
   ```bash
   npm install -g @railway/cli
   ```

2. Login to Railway:
   ```bash
   railway login
   ```

3. Initialize project:
   ```bash
   railway init
   ```

4. Deploy:
   ```bash
   railway up
   ```

### Option 2: Render
Free tier available with automatic deployments.

#### Setup Render Deployment:
1. Go to [Render](https://render.com)
2. Connect your GitHub repository
3. Create new "Web Service"
4. Configure:
   - Build Command: `npm install`
   - Start Command: `node server-mongo.js`
   - Environment: Node

### Option 3: Heroku
Popular platform with easy scaling options.

#### Setup Heroku Deployment:
1. Install Heroku CLI
2. Login: `heroku login`
3. Create app: `heroku create ai-tutor-backend`
4. Deploy: `git push heroku main`

### Option 4: DigitalOcean App Platform
Balanced pricing and features.

### Option 5: AWS/GCP/Azure
Enterprise-grade with more configuration required.

## 📦 Pre-Deployment Setup

### 1. Update Package.json
```json
{
  "scripts": {
    "start": "node server-mongo.js",
    "build": "echo 'Build completed'",
    "postinstall": "echo 'Dependencies installed'"
  },
  "engines": {
    "node": ">=18.0.0",
    "npm": ">=8.0.0"
  }
}
```

### 2. Create Production Server File
The `server-mongo.js` is already configured for production.

### 3. Environment Variables Setup
Copy `.env.production` and update:

**Required Updates:**
- `MONGODB_URI`: Your Atlas connection string
- `FRONTEND_URL`: Your frontend domain
- `CORS_ORIGIN`: Your frontend domain
- `JWT_SECRET`: Generate secure secret

## 🔧 Environment Configuration

### Railway Environment Variables:
```bash
# Set environment variables in Railway dashboard
NODE_ENV=production
MONGODB_URI=mongodb+srv://ai-tutor-admin:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/ai_tutor_admin?retryWrites=true&w=majority
OPENAI_API_KEY=your_openai_api_key_here
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
PINECONE_API_KEY=your_pinecone_api_key_here
PORT=3000
```

## 🐳 Docker Deployment (Optional)

### Dockerfile:
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["node", "server-mongo.js"]
```

### Docker Compose:
```yaml
version: '3.8'
services:
  ai-tutor-backend:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - MONGODB_URI=${MONGODB_URI}
    restart: unless-stopped
```

## 📊 Monitoring & Health Checks

### Health Check Endpoint:
```
GET /health
```

### Response:
```json
{
  "status": "OK",
  "databases": {
    "mongodb": {
      "isConnected": true,
      "readyState": 1
    }
  },
  "uptime": 12345
}
```

## 🔒 Security Checklist

- ✅ Use environment variables for secrets
- ✅ Enable CORS for your domain only
- ✅ Use HTTPS in production
- ✅ Implement rate limiting
- ✅ MongoDB Atlas IP restrictions
- ✅ Regular security updates

## 📈 Performance Optimization

### 1. Database Indexes
MongoDB Atlas automatically creates basic indexes, but you may want to add custom ones:

```javascript
// In MongoDB Atlas, go to Collections > Indexes
db.pdfdocuments.createIndex({ "classLevel": 1, "subject": 1 })
db.topics.createIndex({ "classLevel": 1, "subject": 1, "difficultyLevel": 1 })
db.aiknowledgebases.createIndex({ "metadata.keywords": "text" })
```

### 2. Connection Pooling
Already configured in the MongoDB connection with `maxPoolSize: 10`.

### 3. Caching
Consider implementing Redis for API response caching in high-traffic scenarios.

## 🔄 Deployment Steps

### Step 1: Prepare Code
```bash
# Ensure all dependencies are installed
npm install

# Test locally with production environment
NODE_ENV=production node server-mongo.js
```

### Step 2: Set Up MongoDB Atlas
1. Follow MongoDB Atlas setup above
2. Get connection string
3. Test connection locally

### Step 3: Choose Deployment Platform
1. Railway (Recommended for simplicity)
2. Render (Free tier available)
3. Heroku (Established platform)

### Step 4: Deploy
```bash
# For Railway
railway init
railway up

# For Render - Push to GitHub and connect

# For Heroku
heroku create your-app-name
git push heroku main
```

### Step 5: Configure Environment Variables
Set all required environment variables in your platform's dashboard.

### Step 6: Test Deployment
```bash
# Test health endpoint
curl https://your-app-url.com/health

# Test API endpoints
curl https://your-app-url.com/api/admin/mongo/documents
```

## 🚨 Troubleshooting

### Common Issues:

1. **MongoDB Connection Failed**
   - Check connection string format
   - Verify username/password
   - Check IP whitelist in Atlas

2. **Environment Variables Not Loaded**
   - Ensure `.env` file is not in production
   - Set variables in platform dashboard
   - Check variable names match exactly

3. **File Upload Issues**
   - Ensure upload directory exists
   - Check file size limits
   - Verify multer configuration

4. **API Errors**
   - Check logs in platform dashboard
   - Verify all API keys are set
   - Test endpoints individually

## 📱 Frontend Integration

Once backend is deployed, update your frontend to point to the new API:

```javascript
// In your frontend configuration
const API_BASE_URL = 'https://your-backend-url.com/api';

// For MongoDB endpoints
const ADMIN_API = `${API_BASE_URL}/admin/mongo`;
const STUDENT_API = `${API_BASE_URL}/student/mongo`;
```

## 📞 Support & Monitoring

### Logs Access:
- **Railway**: `railway logs`
- **Render**: Dashboard logs section
- **Heroku**: `heroku logs --tail`

### Performance Monitoring:
- MongoDB Atlas provides built-in monitoring
- Platform dashboards show CPU/memory usage
- Set up error tracking (e.g., Sentry)

---

Your AI Tutor backend is now ready for production deployment with MongoDB Atlas! 🚀

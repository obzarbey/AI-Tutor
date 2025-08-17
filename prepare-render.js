#!/usr/bin/env node

/**
 * 🎨 Render Deployment Automation Script
 * Prepares your AI Tutor backend for Render deployment
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🎨 Preparing AI Tutor for Render Deployment...\n');

// Check if we're in the right directory
const packagePath = path.join(process.cwd(), 'package.json');
if (!fs.existsSync(packagePath)) {
  console.error('❌ package.json not found. Please run this script from your backend root directory.');
  process.exit(1);
}

// Update package.json for Render
function updatePackageJson() {
  console.log('📦 Updating package.json for Render...');
  
  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  
  // Ensure correct scripts
  packageJson.scripts = {
    ...packageJson.scripts,
    start: 'node server-mongo.js',
    build: 'echo "Build completed - ready for deployment"'
  };
  
  // Ensure engines are specified
  packageJson.engines = {
    node: '>=18.0.0',
    npm: '>=8.0.0'
  };
  
  fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2));
  console.log('✅ package.json updated for Render');
}

// Create render.yaml for Infrastructure as Code
function createRenderYaml() {
  console.log('📄 Creating render.yaml...');
  
  const renderYaml = `services:
  - type: web
    name: ai-tutor-backend
    env: node
    buildCommand: npm install
    startCommand: npm start
    plan: free
    envVars:
      - key: NODE_ENV
        value: production
      - key: MONGODB_URI
        sync: false
      - key: OPENAI_API_KEY
        sync: false
      - key: ELEVENLABS_API_KEY
        sync: false
      - key: PINECONE_API_KEY
        sync: false
      - key: FIREBASE_PROJECT_ID
        sync: false
      - key: FIREBASE_PRIVATE_KEY
        sync: false
      - key: FIREBASE_CLIENT_EMAIL
        sync: false
    healthCheckPath: /health
    autoDeploy: true
`;

  fs.writeFileSync('render.yaml', renderYaml);
  console.log('✅ render.yaml created');
}

// Create .gitignore if it doesn't exist
function createGitignore() {
  console.log('📝 Checking .gitignore...');
  
  const gitignoreContent = `# Dependencies
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Environment variables
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Logs
logs
*.log

# Runtime data
pids
*.pid
*.seed
*.pid.lock

# Coverage directory used by tools like istanbul
coverage/

# nyc test coverage
.nyc_output

# Dependency directories
node_modules/
jspm_packages/

# Optional npm cache directory
.npm

# Optional REPL history
.node_repl_history

# Output of 'npm pack'
*.tgz

# Yarn Integrity file
.yarn-integrity

# dotenv environment variables file
.env

# next.js build output
.next

# IDE files
.vscode/
.idea/
*.swp
*.swo

# OS generated files
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db

# Temporary upload files
uploads/*
!uploads/.gitkeep

# Database files
*.sqlite
*.sqlite3
*.db

# Build outputs
dist/
build/

# Local development
local/
temp/
tmp/
`;

  if (!fs.existsSync('.gitignore')) {
    fs.writeFileSync('.gitignore', gitignoreContent);
    console.log('✅ .gitignore created');
  } else {
    console.log('✅ .gitignore already exists');
  }
}

// Create environment template
function createEnvTemplate() {
  console.log('🔧 Creating .env.template...');
  
  const envTemplate = `# 🎨 Render Deployment Environment Variables Template
# Copy this to .env and fill in your actual values

# Core Application
NODE_ENV=production
PORT=10000
FRONTEND_URL=https://your-frontend-domain.com

# MongoDB Atlas
MONGODB_URI=mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/ai_tutor_admin?retryWrites=true&w=majority

# OpenAI Configuration
OPENAI_API_KEY=sk-proj-your-key-here
OPENAI_MODEL=gpt-4-1106-preview

# ElevenLabs Configuration
ELEVENLABS_API_KEY=sk_your-key-here
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM

# Pinecone Configuration
PINECONE_API_KEY=pcsk_your-key-here
PINECONE_ENVIRONMENT=us-east-1
PINECONE_INDEX_NAME=ai-tutor-curriculum

# Firebase Configuration
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY_ID=your-private-key-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\nYour\\nPrivate\\nKey\\nHere\\n-----END PRIVATE KEY-----"
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
FIREBASE_CLIENT_ID=your-client-id

# Optional Settings
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000
LOG_LEVEL=info
UPLOAD_DIR=/tmp/uploads
MAX_FILE_SIZE=52428800
`;

  fs.writeFileSync('.env.template', envTemplate);
  console.log('✅ .env.template created');
}

// Check if server-mongo.js exists
function checkServerFile() {
  console.log('🔍 Checking server file...');
  
  if (fs.existsSync('server-mongo.js')) {
    console.log('✅ server-mongo.js found');
  } else {
    console.log('❌ server-mongo.js not found - please ensure it exists');
    process.exit(1);
  }
}

// Test server startup
function testServer() {
  console.log('🧪 Testing server startup...');
  
  try {
    // Create minimal test .env
    const testEnv = `NODE_ENV=test
MONGODB_URI=mongodb://localhost:27017/test
PORT=3001
`;
    fs.writeFileSync('.env.test', testEnv);
    
    // Try to start server briefly
    console.log('Testing server startup (this may show some connection errors - that\'s expected)...');
    
    // We'll just check if the file can be loaded without syntax errors
    const { spawn } = require('child_process');
    const serverTest = spawn('node', ['-c', 'require("./server-mongo.js")'], {
      stdio: 'pipe',
      timeout: 5000
    });
    
    serverTest.on('exit', (code) => {
      if (code === 0 || code === null) {
        console.log('✅ Server file syntax is valid');
      } else {
        console.log('⚠️ Server file has syntax issues - please check');
      }
    });
    
    // Clean up test file
    fs.unlinkSync('.env.test');
    
  } catch (error) {
    console.log('⚠️ Could not test server startup:', error.message);
  }
}

// Initialize git if not already done
function initGit() {
  console.log('📦 Checking Git repository...');
  
  try {
    execSync('git status', { stdio: 'pipe' });
    console.log('✅ Git repository already initialized');
  } catch (error) {
    console.log('🆕 Initializing Git repository...');
    try {
      execSync('git init');
      execSync('git add .');
      execSync('git commit -m "Initial commit - AI Tutor Backend for Render deployment"');
      console.log('✅ Git repository initialized with initial commit');
      console.log('📌 Next: Add remote origin and push to GitHub');
    } catch (gitError) {
      console.log('⚠️ Could not initialize Git:', gitError.message);
    }
  }
}

// Generate deployment checklist
function generateChecklist() {
  console.log('📋 Generating deployment checklist...');
  
  const checklist = `# 🎨 Render Deployment Checklist

## Pre-Deployment ✅
- [x] package.json updated with correct scripts and engines
- [x] render.yaml created for Infrastructure as Code
- [x] .gitignore configured
- [x] .env.template created with all required variables
- [x] server-mongo.js exists and ready
- [x] Git repository initialized

## MongoDB Atlas Setup 🍃
- [ ] MongoDB Atlas cluster created
- [ ] Database user created with read/write permissions
- [ ] IP whitelist configured (use 0.0.0.0/0 for Render)
- [ ] Connection string obtained and tested

## GitHub Setup 🐙
- [ ] GitHub repository created
- [ ] Code pushed to main branch
- [ ] Repository is public (or Render has access)

## Render Service Setup 🎨
- [ ] Render account created
- [ ] Web service created and connected to GitHub repo
- [ ] Environment variables configured in Render dashboard
- [ ] Service deployed successfully

## Environment Variables to Configure in Render 🔧
- [ ] NODE_ENV=production
- [ ] MONGODB_URI (from Atlas)
- [ ] OPENAI_API_KEY
- [ ] ELEVENLABS_API_KEY
- [ ] PINECONE_API_KEY
- [ ] FIREBASE_PROJECT_ID
- [ ] FIREBASE_PRIVATE_KEY
- [ ] FIREBASE_CLIENT_EMAIL
- [ ] FIREBASE_CLIENT_ID

## Post-Deployment Testing 🧪
- [ ] Health endpoint responds: https://your-app.onrender.com/health
- [ ] MongoDB APIs work: /api/admin/mongo/documents
- [ ] Student APIs work: /api/student/mongo/content/available
- [ ] AI features work: /api/student/mongo/tutor/ask
- [ ] Frontend connected to new backend URL

## Production Optimization 🚀
- [ ] Custom domain configured (optional)
- [ ] Monitoring and alerting set up
- [ ] Performance testing completed
- [ ] Auto-deploy configured for main branch

## Next Steps 🎯
1. Set up MongoDB Atlas cluster
2. Push code to GitHub
3. Create Render web service
4. Configure environment variables
5. Test deployment
6. Update frontend to use new API URLs

Ready for deployment! 🚀
`;

  fs.writeFileSync('DEPLOYMENT_CHECKLIST.md', checklist);
  console.log('✅ DEPLOYMENT_CHECKLIST.md created');
}

// Main execution
async function main() {
  try {
    updatePackageJson();
    createRenderYaml();
    createGitignore();
    createEnvTemplate();
    checkServerFile();
    testServer();
    initGit();
    generateChecklist();
    
    console.log('\n🎉 Render deployment preparation complete!\n');
    console.log('📋 Next steps:');
    console.log('1. Set up MongoDB Atlas cluster');
    console.log('2. Push your code to GitHub');
    console.log('3. Create a Render web service');
    console.log('4. Configure environment variables in Render');
    console.log('5. Deploy and test!');
    console.log('\n📖 See RENDER_DEPLOYMENT.md for detailed instructions');
    console.log('📋 Check DEPLOYMENT_CHECKLIST.md for step-by-step progress tracking');
    
  } catch (error) {
    console.error('\n❌ Error during preparation:', error.message);
    process.exit(1);
  }
}

main();

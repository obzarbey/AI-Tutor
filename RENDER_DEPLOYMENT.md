# 🎨 Render Deployment Guide for AI Tutor Backend

## Prerequisites
- [x] MongoDB Atlas cluster set up
- [x] GitHub repository with your code
- [x] All API keys ready (OpenAI, ElevenLabs, Pinecone, Firebase)

## Step 1: Prepare Your Code for Render

### 1.1 Update package.json scripts
Your package.json is already configured with:
```json
{
  "scripts": {
    "start": "node server-mongo.js",
    "build": "echo 'Build completed - ready for deployment'"
  },
  "engines": {
    "node": ">=18.0.0",
    "npm": ">=8.0.0"
  }
}
```

### 1.2 Create render.yaml (Optional - for Infrastructure as Code)
```yaml
services:
  - type: web
    name: ai-tutor-backend
    env: node
    buildCommand: npm install
    startCommand: npm start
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
    healthCheckPath: /health
```

## Step 2: Set Up MongoDB Atlas Connection

### 2.1 Get Your MongoDB Atlas Connection String
1. Go to [MongoDB Atlas](https://cloud.mongodb.com)
2. Navigate to your cluster
3. Click "Connect" → "Connect your application"
4. Copy the connection string:
```
mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/ai_tutor_admin?retryWrites=true&w=majority
```

### 2.2 Test Connection Locally
```bash
# Update your .env file with MongoDB Atlas URI
echo "MONGODB_URI=mongodb+srv://your-connection-string" >> .env

# Test locally
npm start
```

## Step 3: Deploy to Render

### 3.1 Push Code to GitHub
```bash
# Initialize git if not already done
git init
git add .
git commit -m "Initial commit - AI Tutor Backend for Render deployment"

# Push to GitHub
git remote add origin https://github.com/yourusername/ai-tutor-backend.git
git branch -M main
git push -u origin main
```

### 3.2 Create Render Web Service
1. Go to [Render Dashboard](https://dashboard.render.com)
2. Click "New +" → "Web Service"
3. Connect your GitHub repository
4. Configure the service:

**Basic Settings:**
- **Name**: `ai-tutor-backend`
- **Environment**: `Node`
- **Region**: Choose closest to your users
- **Branch**: `main`
- **Root Directory**: Leave blank (unless your backend is in a subfolder)

**Build & Deploy:**
- **Build Command**: `npm install`
- **Start Command**: `npm start`

**Advanced Settings:**
- **Auto-Deploy**: Yes (deploys on every push)
- **Health Check Path**: `/health`

## Step 4: Configure Environment Variables

In the Render dashboard, add these environment variables:

### 4.1 Core Application Settings
```
NODE_ENV=production
PORT=10000
FRONTEND_URL=https://your-frontend-domain.com
```

### 4.2 MongoDB Configuration
```
MONGODB_URI=mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/ai_tutor_admin?retryWrites=true&w=majority
```

### 4.3 AI Service API Keys
```
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4-1106-preview

ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM

PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_ENVIRONMENT=us-east-1
PINECONE_INDEX_NAME=ai-tutor-curriculum
```

### 4.4 Firebase Configuration
```
FIREBASE_PROJECT_ID=ai-tutor-oshan
FIREBASE_PRIVATE_KEY_ID=96eb460c4467a85f8b9e49580788a8ab334ae5ea
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDVMbz88fSCM7IS
gvKcvZbs1jZaGwhpoferMsoBUpsT0iwfWSkPYiTQ3g82KpFFnaqbJaGGTk2DHD4y
DkKNcJ3zNm9P2pMYZa9FpAZ5zMY287GrZfPdzROY1/x6p504PBOKAFfwQnPlBKMa
YR8nOo9qJLEYmXn8/oh9qL56+gZYxJ4T3oiXd/ZhD/KHjwcnSzI3FI0oZ3SCChRg
4ORFj+pIor1rqVvrTtt4k8IcaHhI6c4BrdjBeZXJKJQ5OBLlzN0guq7zb2iJF/CW
ZRs1ls8b2aUn/Wr1DNqoiaOe03Q9+MSMOBEq7UAUgLpyZb78L5nXDuYKWNHmLvG5
UdEksyXBAgMBAAECggEAFdC+oCWEGcn/bUcqsKDyhNlQpidrqh98RUTvsx3y/Mlo
tsEmuJ/C2P/4D4NglSk9OsipfsxGwI/5yfZ37JrlrBcEYef3CFaTY61qn45gNAxQ
wGiw1nVJ4uiAZJlVNwVoEcWCOiAaqt3ZcMrCZ38QYNH7WziNPoxZ3CiRwT9nZIVz
lb9p4JlC/7eqNYJ1+yV62eVuB+YGZLBD7vbsIJl0f2rIr7FWi/fZm8cEyXZzW3ZS
SAgRew6bObe7Z3MLlN2EvhXI06ZU+CWNk2uDQipZs16+KTiuiwN/8PHNHp88YFf/
piSfmeDVRtuKD8dO2g463l3vnUT5k7gmGSNB1A8ZtwKBgQDqVk/70t5NXTYF/0+o
oncp9gPXZilH0/Oto3gkRFPeV1glwM81h9BMX9UNkT4YW5UKvodO49ABPdg6fq6I
ibfdYeNnff4veWppVaM5oVdgOVaHSMj9CPNqQjIvrjj2kcP6PtcRaKZ3a+UogxWL
mYfJM19cTEjdndEKmstGjlqnwwKBgQDo5xIn3ILFcu/r1qMpjHBmDu6sqS376uRw
mvtdpI0+uZdk7CxI1c9QERr2acrjyGQf8PSP6wHYr1A7OInLNSw3oMPqZ/4f0QIg
MOfMz+WGtAZlMDWTxT/gHhnjh/5fbfs2MFS5JMR4uMMiSipkFM9DoMKYB9rzCn27
6IPe2AuoKwKBgQCdeZ1MZDthj/cC9ryIXY1o1Ftmf8/T5hpGIKlW7dfSfa3NyRE2
LuuKt4fME0PASKMS0lDJcgxRGUdan9EYDjxR+DtCTAfpzVT2Lkd/Le4yyrVcOkxe
xooVaSCirBi5keE6JMqQd1wOuqIHpHdxFZ6LVguKUfVRgIF+9+EMrBM90wKBgAUm
Pr+E35tP/EABod/kTAPlpp9Iqkycl+ppcs9SORE+9zrzAdOmbov9pNP36NV6c8RF
BpM8BfFtht+YU2ubxFuCgXJoVDUN4PcnPajIm/GLf2yzUSvwO4ZQBBCEzDn964T6
MpVZW8KzixTyANfvodmD72l/GvcurzL9ZBUEP9W7AoGAK75N4NFSd55wXXk4+zGQ
5SSgcX8zBgItP7rdpRDDkkQagepHsD0wRZz1OlMUfrp7RVjYFOsiCx4UwKcYBLe2
v2CRs1iPpHgN2PDuE7F5+fqoP7yP+1AOmL/8WLXnzUFnXTDBTLqeP+qjSAOFZQF9
zH09BMBE1Z1PPGkiDLyEO1Q=
-----END PRIVATE KEY-----"
FIREBASE_CLIENT_EMAIL=your_firebase_client_email@your-project.iam.gserviceaccount.com
FIREBASE_CLIENT_ID=your_firebase_client_id
```

### 4.5 Optional Settings
```
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000
LOG_LEVEL=info
UPLOAD_DIR=/tmp/uploads
MAX_FILE_SIZE=52428800
```

## Step 5: Deploy and Test

### 5.1 Initial Deployment
1. Click "Create Web Service" in Render
2. Wait for the build to complete (5-10 minutes)
3. Your app will be available at: `https://your-app-name.onrender.com`

### 5.2 Test Your Deployment
```bash
# Test health endpoint
curl https://your-app-name.onrender.com/health

# Test MongoDB endpoints
curl https://your-app-name.onrender.com/api/admin/mongo/documents
curl https://your-app-name.onrender.com/api/student/mongo/content/available

# Test AI features
curl -X POST https://your-app-name.onrender.com/api/student/mongo/tutor/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"What is algebra?","context":{"classLevel":9,"subject":"Mathematics"}}'
```

## Step 6: Render-Specific Optimizations

### 6.1 Free Tier Considerations
- **Sleep Mode**: Free services sleep after 15 minutes of inactivity
- **Build Time**: 10-minute build timeout
- **Monthly Hours**: 750 hours/month limit

### 6.2 Keep Service Alive (Optional)
```javascript
// Add to your server-mongo.js for free tier
if (process.env.NODE_ENV === 'production') {
  setInterval(() => {
    // Ping your own health endpoint every 14 minutes
    fetch(`${process.env.RENDER_EXTERNAL_URL}/health`)
      .catch(console.error);
  }, 14 * 60 * 1000);
}
```

### 6.3 Logging and Monitoring
```javascript
// Enhanced logging for production
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});
```

## Step 7: Custom Domain (Optional)

1. Go to your Render service dashboard
2. Click "Settings" → "Custom Domains"
3. Add your domain
4. Configure DNS with your domain provider:
   ```
   Type: CNAME
   Name: api (or your subdomain)
   Value: your-app-name.onrender.com
   ```

## Step 8: Monitoring and Maintenance

### 8.1 View Logs
- Go to Render dashboard → Your service → "Logs"
- Monitor for errors and performance issues

### 8.2 Auto-Deploy
- Enabled by default
- Every push to main branch triggers deployment
- Can be disabled in service settings

### 8.3 Database Monitoring
- Monitor MongoDB Atlas metrics
- Set up alerts for connection issues
- Regular backups (Atlas handles this)

## 🚨 Troubleshooting

### Common Issues:

1. **Build Fails**
   - Check Node.js version in package.json engines
   - Verify all dependencies in package.json
   - Check build logs for specific errors

2. **Environment Variables Not Working**
   - Ensure no extra spaces in variable names
   - Check for typos in variable names
   - Restart service after adding variables

3. **MongoDB Connection Issues**
   - Verify connection string format
   - Check MongoDB Atlas IP whitelist (0.0.0.0/0 for Render)
   - Test connection string locally first

4. **API Timeouts**
   - Free tier has 30-second request timeout
   - Optimize AI API calls
   - Consider caching responses

## 🎉 Success! Your AI Tutor is Live!

**Your Live URLs:**
- **API Base**: `https://your-app-name.onrender.com`
- **Health Check**: `https://your-app-name.onrender.com/health`
- **Admin APIs**: `https://your-app-name.onrender.com/api/admin/mongo/*`
- **Student APIs**: `https://your-app-name.onrender.com/api/student/mongo/*`

**Next Steps:**
1. Update your frontend to use the new API URLs
2. Test all features thoroughly
3. Monitor performance and logs
4. Consider upgrading to paid plan for production traffic

**Render Free Tier Benefits:**
- ✅ Free SSL certificates
- ✅ Automatic deployments
- ✅ Easy scaling when ready
- ✅ Built-in monitoring
- ✅ No credit card required

Your AI Tutor backend is now live on Render with MongoDB Atlas! 🚀

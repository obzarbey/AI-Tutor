#!/usr/bin/env node

/**
 * AI Tutor Backend - Production Deployment Script
 * This script helps automate the deployment process
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

class DeploymentHelper {
  constructor() {
    this.platform = process.argv[2];
    this.validPlatforms = ['railway', 'render', 'heroku', 'docker'];
  }

  async deploy() {
    console.log('🚀 AI Tutor Backend Deployment Helper\n');

    if (!this.platform || !this.validPlatforms.includes(this.platform)) {
      this.showHelp();
      return;
    }

    try {
      await this.preDeploymentChecks();
      await this.deployToPlatform();
    } catch (error) {
      console.error('❌ Deployment failed:', error.message);
      process.exit(1);
    }
  }

  async preDeploymentChecks() {
    console.log('🔍 Running pre-deployment checks...\n');

    // Check if required files exist
    const requiredFiles = [
      'package.json',
      'server-mongo.js',
      '.env.production'
    ];

    for (const file of requiredFiles) {
      if (!fs.existsSync(file)) {
        throw new Error(`Required file missing: ${file}`);
      }
    }
    console.log('✅ All required files present');

    // Check dependencies
    try {
      execSync('npm list --depth=0', { stdio: 'ignore' });
      console.log('✅ Dependencies installed');
    } catch (error) {
      console.log('📦 Installing dependencies...');
      execSync('npm install', { stdio: 'inherit' });
    }

    // Test the application
    console.log('🧪 Testing application...');
    try {
      execSync('npm run test:mongo', { stdio: 'ignore', timeout: 30000 });
      console.log('✅ Tests passed');
    } catch (error) {
      console.log('⚠️ Some tests failed, but continuing deployment...');
    }

    console.log('');
  }

  async deployToPlatform() {
    switch (this.platform) {
      case 'railway':
        await this.deployToRailway();
        break;
      case 'render':
        await this.deployToRender();
        break;
      case 'heroku':
        await this.deployToHeroku();
        break;
      case 'docker':
        await this.deployWithDocker();
        break;
    }
  }

  async deployToRailway() {
    console.log('🚄 Deploying to Railway...\n');

    try {
      // Check if Railway CLI is installed
      execSync('railway --version', { stdio: 'ignore' });
    } catch (error) {
      console.log('📥 Installing Railway CLI...');
      execSync('npm install -g @railway/cli', { stdio: 'inherit' });
    }

    // Login check
    try {
      execSync('railway whoami', { stdio: 'ignore' });
      console.log('✅ Already logged in to Railway');
    } catch (error) {
      console.log('🔐 Please login to Railway:');
      execSync('railway login', { stdio: 'inherit' });
    }

    // Initialize or connect project
    if (!fs.existsSync('.railway')) {
      console.log('🆕 Initializing new Railway project...');
      execSync('railway init', { stdio: 'inherit' });
    }

    // Set environment variables
    console.log('⚙️ Setting environment variables...');
    this.setRailwayEnvironmentVariables();

    // Deploy
    console.log('🚀 Deploying to Railway...');
    execSync('railway up', { stdio: 'inherit' });

    console.log('\n✅ Deployment to Railway completed!');
    console.log('🌐 Your app will be available at the Railway-provided URL');
  }

  async deployToRender() {
    console.log('🎨 Deploying to Render...\n');

    console.log('To deploy to Render:');
    console.log('1. Go to https://render.com');
    console.log('2. Connect your GitHub repository');
    console.log('3. Create a new "Web Service"');
    console.log('4. Use these settings:');
    console.log('   - Build Command: npm install');
    console.log('   - Start Command: npm start');
    console.log('   - Environment: Node');
    console.log('5. Add environment variables from .env.production');
    console.log('\n📋 Environment variables to set:');
    this.showEnvironmentVariables();
  }

  async deployToHeroku() {
    console.log('🟣 Deploying to Heroku...\n');

    try {
      execSync('heroku --version', { stdio: 'ignore' });
    } catch (error) {
      throw new Error('Heroku CLI not installed. Please install from https://devcenter.heroku.com/articles/heroku-cli');
    }

    // Login check
    try {
      execSync('heroku whoami', { stdio: 'ignore' });
      console.log('✅ Already logged in to Heroku');
    } catch (error) {
      console.log('🔐 Please login to Heroku:');
      execSync('heroku login', { stdio: 'inherit' });
    }

    // Create app
    const appName = `ai-tutor-backend-${Date.now()}`;
    console.log(`🆕 Creating Heroku app: ${appName}`);
    execSync(`heroku create ${appName}`, { stdio: 'inherit' });

    // Set environment variables
    console.log('⚙️ Setting environment variables...');
    this.setHerokuEnvironmentVariables(appName);

    // Deploy
    console.log('🚀 Deploying to Heroku...');
    execSync('git add .', { stdio: 'inherit' });
    execSync('git commit -m "Deploy to Heroku" || true', { stdio: 'inherit' });
    execSync('git push heroku main', { stdio: 'inherit' });

    console.log(`\n✅ Deployment to Heroku completed!`);
    console.log(`🌐 Your app is available at: https://${appName}.herokuapp.com`);
  }

  async deployWithDocker() {
    console.log('🐳 Building Docker image...\n');

    try {
      execSync('docker --version', { stdio: 'ignore' });
    } catch (error) {
      throw new Error('Docker not installed. Please install Docker Desktop');
    }

    // Build image
    console.log('🔨 Building Docker image...');
    execSync('docker build -t ai-tutor-backend .', { stdio: 'inherit' });

    // Create .env file for docker
    if (fs.existsSync('.env.production')) {
      fs.copyFileSync('.env.production', '.env');
      console.log('✅ Environment file prepared for Docker');
    }

    console.log('\n✅ Docker image built successfully!');
    console.log('🚀 To run locally with Docker:');
    console.log('   docker run -p 3000:3000 --env-file .env ai-tutor-backend');
    console.log('\n📦 To deploy with Docker Compose:');
    console.log('   docker-compose up -d');
  }

  setRailwayEnvironmentVariables() {
    const envVars = this.getEnvironmentVariables();
    
    for (const [key, value] of Object.entries(envVars)) {
      try {
        execSync(`railway variables set ${key}="${value}"`, { stdio: 'ignore' });
        console.log(`✅ Set ${key}`);
      } catch (error) {
        console.log(`⚠️ Failed to set ${key}`);
      }
    }
  }

  setHerokuEnvironmentVariables(appName) {
    const envVars = this.getEnvironmentVariables();
    
    for (const [key, value] of Object.entries(envVars)) {
      try {
        execSync(`heroku config:set ${key}="${value}" --app ${appName}`, { stdio: 'ignore' });
        console.log(`✅ Set ${key}`);
      } catch (error) {
        console.log(`⚠️ Failed to set ${key}`);
      }
    }
  }

  getEnvironmentVariables() {
    const envFile = '.env.production';
    if (!fs.existsSync(envFile)) {
      throw new Error('.env.production file not found');
    }

    const envContent = fs.readFileSync(envFile, 'utf8');
    const envVars = {};

    envContent.split('\n').forEach(line => {
      line = line.trim();
      if (line && !line.startsWith('#')) {
        const [key, ...valueParts] = line.split('=');
        if (key && valueParts.length > 0) {
          envVars[key] = valueParts.join('=').replace(/^["']|["']$/g, '');
        }
      }
    });

    return envVars;
  }

  showEnvironmentVariables() {
    const envVars = this.getEnvironmentVariables();
    console.log('\n📋 Required Environment Variables:');
    Object.keys(envVars).forEach(key => {
      console.log(`   ${key}`);
    });
  }

  showHelp() {
    console.log('Usage: node deploy.js <platform>');
    console.log('\nAvailable platforms:');
    console.log('  railway  - Deploy to Railway (recommended)');
    console.log('  render   - Deploy to Render (shows instructions)');
    console.log('  heroku   - Deploy to Heroku');
    console.log('  docker   - Build Docker image');
    console.log('\nExamples:');
    console.log('  node deploy.js railway');
    console.log('  node deploy.js docker');
    console.log('\nBefore deployment, ensure you have:');
    console.log('  1. Updated .env.production with your MongoDB Atlas connection string');
    console.log('  2. All API keys configured');
    console.log('  3. Git repository initialized (for some platforms)');
  }
}

// Run deployment
const deployer = new DeploymentHelper();
deployer.deploy().catch(console.error);

module.exports = DeploymentHelper;

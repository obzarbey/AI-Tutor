#!/usr/bin/env node

/**
 * MongoDB Atlas Setup Helper
 * Helps you set up MongoDB Atlas and get the connection string
 */

const readline = require('readline');
const axios = require('axios');
const fs = require('fs');

class MongoAtlasSetup {
  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
  }

  async setup() {
    console.log('🍃 MongoDB Atlas Setup Helper\n');
    console.log('This will help you set up MongoDB Atlas for your AI Tutor app.\n');

    try {
      await this.gatherInfo();
      this.showInstructions();
      await this.testConnection();
    } catch (error) {
      console.error('❌ Setup failed:', error.message);
    } finally {
      this.rl.close();
    }
  }

  async gatherInfo() {
    console.log('📋 Let\'s gather some information:\n');

    this.clusterName = await this.question('Enter your MongoDB Atlas cluster name (default: ai-tutor-cluster): ') || 'ai-tutor-cluster';
    this.username = await this.question('Enter your MongoDB Atlas username (default: ai-tutor-admin): ') || 'ai-tutor-admin';
    this.password = await this.question('Enter your MongoDB Atlas password: ');
    this.region = await this.question('Enter your Atlas cluster region (e.g., cluster0.xxxxx.mongodb.net): ');

    if (!this.password || !this.region) {
      throw new Error('Password and region are required');
    }
  }

  showInstructions() {
    console.log('\n🚀 MongoDB Atlas Setup Instructions:\n');

    console.log('1. 📱 Go to https://cloud.mongodb.com');
    console.log('2. 🔐 Sign up or log in to your account');
    console.log('3. 🆕 Create a new project called "AI Tutor"');
    console.log('4. 🏗️ Build a database (choose FREE tier)');
    console.log('5. ⚙️ Configure your cluster:');
    console.log(`   - Cluster Name: ${this.clusterName}`);
    console.log(`   - Choose your preferred cloud provider and region`);
    console.log('6. 👤 Create Database User:');
    console.log(`   - Username: ${this.username}`);
    console.log(`   - Password: ${this.password}`);
    console.log('   - Database User Privileges: "Read and write to any database"');
    console.log('7. 🌐 Network Access:');
    console.log('   - For development: Add your current IP');
    console.log('   - For production: Add 0.0.0.0/0 (allow from anywhere)');
    console.log('   - ⚠️  Restrict to specific IPs in production for security');

    const connectionString = this.generateConnectionString();
    console.log('\n🔗 Your MongoDB Connection String:');
    console.log(`${connectionString}\n`);

    this.updateEnvironmentFile(connectionString);
  }

  generateConnectionString() {
    return `mongodb+srv://${this.username}:${this.password}@${this.region}/ai_tutor_admin?retryWrites=true&w=majority`;
  }

  updateEnvironmentFile(connectionString) {
    const envFile = '.env.production';
    
    try {
      let envContent = '';
      
      if (fs.existsSync(envFile)) {
        envContent = fs.readFileSync(envFile, 'utf8');
      }

      // Update or add MONGODB_URI
      if (envContent.includes('MONGODB_URI=')) {
        envContent = envContent.replace(
          /MONGODB_URI=.*/,
          `MONGODB_URI=${connectionString}`
        );
      } else {
        envContent += `\nMONGODB_URI=${connectionString}\n`;
      }

      fs.writeFileSync(envFile, envContent);
      console.log(`✅ Updated ${envFile} with your MongoDB connection string`);
    } catch (error) {
      console.log(`⚠️ Could not update ${envFile}: ${error.message}`);
    }
  }

  async testConnection() {
    const test = await this.question('\n🧪 Would you like to test the connection? (y/n): ');
    
    if (test.toLowerCase() === 'y' || test.toLowerCase() === 'yes') {
      console.log('\n🔍 Testing MongoDB connection...');
      
      try {
        // Test connection using mongoose
        const mongoose = require('mongoose');
        const connectionString = this.generateConnectionString();
        
        await mongoose.connect(connectionString, {
          useNewUrlParser: true,
          useUnifiedTopology: true,
          serverSelectionTimeoutMS: 5000
        });

        console.log('✅ MongoDB connection successful!');
        console.log('🎉 Your database is ready to use.');
        
        await mongoose.disconnect();
      } catch (error) {
        console.log('❌ Connection failed:', error.message);
        console.log('\n🔧 Troubleshooting tips:');
        console.log('   1. Check your username and password');
        console.log('   2. Verify your cluster region/hostname');
        console.log('   3. Ensure your IP is whitelisted in Network Access');
        console.log('   4. Wait a few minutes for the cluster to be fully ready');
      }
    }
  }

  question(prompt) {
    return new Promise((resolve) => {
      this.rl.question(prompt, resolve);
    });
  }
}

// Additional helper functions
class ProductionChecklist {
  static show() {
    console.log('\n✅ Production Deployment Checklist:\n');
    
    const checklist = [
      '🍃 MongoDB Atlas cluster created and configured',
      '🔐 Database user created with proper permissions',
      '🌐 Network access configured (IP whitelist)',
      '🔑 All API keys added to environment variables',
      '🚀 Deployment platform chosen (Railway/Render/Heroku)',
      '🧪 Application tested locally with production config',
      '📱 Frontend updated to use production API URLs',
      '📊 Monitoring and logging configured',
      '🔒 Security settings reviewed',
      '🔄 Backup strategy planned'
    ];

    checklist.forEach((item, index) => {
      console.log(`${index + 1}. ${item}`);
    });

    console.log('\n📞 Need help? Check the DEPLOYMENT.md file for detailed instructions.');
  }
}

// Run setup if called directly
if (require.main === module) {
  const setup = new MongoAtlasSetup();
  
  if (process.argv[2] === '--checklist') {
    ProductionChecklist.show();
  } else {
    setup.setup();
  }
}

module.exports = { MongoAtlasSetup, ProductionChecklist };

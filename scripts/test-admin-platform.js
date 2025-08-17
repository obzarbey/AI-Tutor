const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';

class AdminPlatformTester {
  constructor() {
    this.baseURL = BASE_URL;
    this.documentId = null;
  }

  async testServerHealth() {
    try {
      console.log('🔍 Testing server health...');
      const response = await axios.get(`${this.baseURL}/health`);
      console.log('✅ Server health:', response.data);
      return true;
    } catch (error) {
      console.error('❌ Server health check failed:', error.message);
      return false;
    }
  }

  async testAPIEndpoints() {
    try {
      console.log('🔍 Testing API endpoints...');
      const response = await axios.get(this.baseURL);
      console.log('✅ API info:', JSON.stringify(response.data, null, 2));
      return true;
    } catch (error) {
      console.error('❌ API endpoints test failed:', error.message);
      return false;
    }
  }

  async testAdminDashboardStats() {
    try {
      console.log('🔍 Testing admin dashboard stats...');
      const response = await axios.get(`${this.baseURL}/api/admin/dashboard/stats`);
      console.log('✅ Dashboard stats:', JSON.stringify(response.data, null, 2));
      return true;
    } catch (error) {
      console.error('❌ Dashboard stats test failed:', error.message);
      console.error('Error details:', error.response?.data || error.message);
      return false;
    }
  }

  async testDocumentsList() {
    try {
      console.log('🔍 Testing documents list...');
      const response = await axios.get(`${this.baseURL}/api/admin/documents`);
      console.log('✅ Documents list:', JSON.stringify(response.data, null, 2));
      return true;
    } catch (error) {
      console.error('❌ Documents list test failed:', error.message);
      console.error('Error details:', error.response?.data || error.message);
      return false;
    }
  }

  async testStudentSubjects() {
    try {
      console.log('🔍 Testing student subjects endpoint...');
      const response = await axios.get(`${this.baseURL}/api/student/subjects/10`);
      console.log('✅ Student subjects (Class 10):', JSON.stringify(response.data, null, 2));
      return true;
    } catch (error) {
      console.error('❌ Student subjects test failed:', error.message);
      console.error('Error details:', error.response?.data || error.message);
      return false;
    }
  }

  async testStudentSearch() {
    try {
      console.log('🔍 Testing student search endpoint...');
      const response = await axios.get(`${this.baseURL}/api/student/search/topics?query=mathematics&classLevel=10`);
      console.log('✅ Student search results:', JSON.stringify(response.data, null, 2));
      return true;
    } catch (error) {
      console.error('❌ Student search test failed:', error.message);
      console.error('Error details:', error.response?.data || error.message);
      return false;
    }
  }

  async runAllTests() {
    console.log('🚀 Starting AI Tutor Admin Platform Tests\n');

    const tests = [
      { name: 'Server Health', test: () => this.testServerHealth() },
      { name: 'API Endpoints', test: () => this.testAPIEndpoints() },
      { name: 'Admin Dashboard Stats', test: () => this.testAdminDashboardStats() },
      { name: 'Documents List', test: () => this.testDocumentsList() },
      { name: 'Student Subjects', test: () => this.testStudentSubjects() },
      { name: 'Student Search', test: () => this.testStudentSearch() }
    ];

    let passed = 0;
    let failed = 0;

    for (const test of tests) {
      console.log(`\n--- ${test.name} ---`);
      try {
        const result = await test.test();
        if (result) {
          passed++;
        } else {
          failed++;
        }
      } catch (error) {
        console.error(`❌ ${test.name} failed with exception:`, error.message);
        failed++;
      }
      console.log(''); // Add spacing
    }

    console.log('\n📊 Test Results Summary:');
    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`📈 Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%`);

    if (failed === 0) {
      console.log('\n🎉 All tests passed! Admin Platform is ready for use.');
    } else {
      console.log('\n⚠️ Some tests failed. Check the database connection and configuration.');
    }

    return { passed, failed };
  }

  // Additional utility methods for manual testing
  async createSampleDocument() {
    try {
      console.log('📄 Creating sample document for testing...');
      
      // This would normally upload a real PDF file
      // For testing, we'll simulate the API call structure
      const sampleData = {
        classLevel: 10,
        subject: 'Mathematics',
        curriculumBoard: 'NCERT'
      };

      console.log('📝 Sample document data:', sampleData);
      console.log('💡 To upload a real PDF, use the upload endpoint with multipart/form-data');
      
      return sampleData;
    } catch (error) {
      console.error('❌ Error creating sample document:', error.message);
      return null;
    }
  }

  async demonstrateWorkflow() {
    console.log('\n🔄 Demonstrating Admin Platform Workflow:');
    console.log('1. 📚 Upload PDF textbook (POST /api/admin/upload-pdf)');
    console.log('2. 🤖 Process with AI (POST /api/admin/process-pdf/:id)');
    console.log('3. 📊 Monitor progress (GET /api/admin/processing-status/:id)');
    console.log('4. ✅ Validate content (POST /api/admin/validate-content/:id)');
    console.log('5. 👥 Review validation report (GET /api/admin/validation-report/:id)');
    console.log('6. ✔️ Approve topics (POST /api/admin/approve-topic/:validationId)');
    console.log('7. 🎓 Content available to students (GET /api/student/*)');
    console.log('\n💡 Run individual API tests to see the platform in action!');
  }
}

// Run tests if called directly
if (require.main === module) {
  const tester = new AdminPlatformTester();
  
  // Parse command line arguments
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case 'health':
      tester.testServerHealth();
      break;
    case 'dashboard':
      tester.testAdminDashboardStats();
      break;
    case 'workflow':
      tester.demonstrateWorkflow();
      break;
    case 'sample':
      tester.createSampleDocument();
      break;
    default:
      tester.runAllTests();
  }
}

module.exports = AdminPlatformTester;

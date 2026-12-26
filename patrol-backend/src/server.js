import app from './app.js'
import dotenv from 'dotenv'
import { testConnection, syncDatabase } from './db/config.js'
import { getAllAdmins } from './db/models/index.js'
import { initializePatrolJobs } from './jobs/patrol-jobs.js'

dotenv.config()

const PORT = process.env.PORT || 5000

// Initialize database and start server
async function startServer() {
  try {
    // Test database connection
    const connected = await testConnection()
    if (!connected) {
      console.error('Failed to connect to database. Please check your PostgreSQL configuration.')
      process.exit(1)
    }
    
    // Sync database models (create tables if they don't exist)
    await syncDatabase()
    
    // Check if any admin exists
    const existingAdmins = await getAllAdmins()
    if (existingAdmins.length === 0) {
      console.log('\n⚠️  No admin accounts found in database!')
      console.log('Run: npm run seed')
      console.log('This will create a super-admin account using SUPER_ADMIN_PASSWORD from .env\n')
    }
    
    // Initialize background jobs (cron jobs for patrol system)
    initializePatrolJobs()
    
    // Start the server
    app.listen(PORT, () => {
      console.log(`Backend running on http://localhost:${PORT}`)
      console.log('Database: PostgreSQL')
      if (existingAdmins.length > 0) {
        console.log(`Admin accounts: ${existingAdmins.length}`)
      }
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()

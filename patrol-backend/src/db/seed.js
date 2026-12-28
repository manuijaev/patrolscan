import { Sequelize } from 'sequelize'
import bcrypt from 'bcrypt'
import dotenv from 'dotenv'
import { getAdminByEmail, createAdmin, getAllAdmins, getAllGuards } from './models/index.js'

dotenv.config()

async function createDatabaseIfNotExists() {
  // Connect without database to create it
  const adminSequelize = new Sequelize(
    process.env.DB_NAME || 'patrol_dashboard',
    process.env.DB_USER || 'postgres',
    process.env.DB_PASSWORD || 'postgres',
    {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 5432,
      dialect: 'postgres',
      logging: false
    }
  )
  
  try {
    await adminSequelize.query(`CREATE DATABASE ${process.env.DB_NAME || 'patrol_dashboard'}`)
    console.log('Database created successfully.')
  } catch (error) {
    if (error.message.includes('already exists')) {
      console.log('Database already exists.')
    } else {
      console.log('Database creation skipped:', error.message)
    }
  } finally {
    await adminSequelize.close()
  }
}

async function seed() {
  try {
    // First, try to create the database
    await createDatabaseIfNotExists()
    
    // Import after database is created
    const { testConnection, syncDatabase } = await import('./config.js')
    const { linkOrphanSupervisors } = await import('./link-supervisors.js')
    
    // Test database connection
    console.log('Testing database connection...')
    const connected = await testConnection()
    if (!connected) {
      console.error('Failed to connect to database.')
      process.exit(1)
    }
    
    // Sync database models
    console.log('Syncing database models...')
    await syncDatabase()
    
    // Check if admin exists
    const existingAdmins = await getAllAdmins()
    
    if (existingAdmins.length === 0) {
      // Create default super-admin from environment
      const superAdminEmail = process.env.SUPER_ADMIN_EMAIL || 'kenyaniemmanuel44@gmail.com'
      const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD
      
      if (!superAdminPassword) {
        console.error('ERROR: SUPER_ADMIN_PASSWORD environment variable is required for initial setup')
        process.exit(1)
      }
      
      const hashedPassword = bcrypt.hashSync(superAdminPassword, 10)
      await createAdmin({
        email: superAdminEmail,
        password: hashedPassword,
        role: 'super-admin',
        isActive: true,
        inviteAccepted: true
      })
      console.log(`Super-admin created: ${superAdminEmail}`)
      console.log('IMPORTANT: Change the password after first login!')
    } else {
      console.log('Admin(s) already exist in database. Skipping seed.')
    }
    
    // Update existing guards to have isActive = true if not set
    try {
      const allGuards = await getAllGuards()
      for (const guard of allGuards) {
        if (guard.isActive === undefined || guard.isActive === null) {
          guard.isActive = true
          await guard.save()
          console.log(`Updated guard ${guard.name} to isActive = true`)
        }
      }
    } catch (err) {
      console.log('Guard migration skipped:', err.message)
    }
    
    await linkOrphanSupervisors()

    console.log('Database seeding completed successfully!')
    process.exit(0)
  } catch (error) {
    console.error('Seeding failed:', error)
    process.exit(1)
  }
}

seed()

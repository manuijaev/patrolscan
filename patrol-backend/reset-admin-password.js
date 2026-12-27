// Reset admin password to match .env
import dotenv from 'dotenv'
import bcrypt from 'bcrypt'
import sequelize from './src/db/config.js'
import Admin from './src/db/models/Admin.js'

dotenv.config()

async function resetPassword() {
  try {
    console.log('Connecting to database...')
    await sequelize.authenticate()
    console.log('Connected')
    
    const email = process.env.SUPER_ADMIN_EMAIL || 'kenyaniemmanuel44@gmail.com'
    const password = process.env.SUPER_ADMIN_PASSWORD
    
    if (!password) {
      console.error('SUPER_ADMIN_PASSWORD not set in .env')
      process.exit(1)
    }
    
    console.log(`Looking for admin: ${email}`)
    const admin = await Admin.findOne({ where: { email } })
    
    if (!admin) {
      console.error(`Admin not found: ${email}`)
      process.exit(1)
    }
    
    const hashedPassword = bcrypt.hashSync(password, 10)
    await admin.update({ password: hashedPassword })
    
    console.log(`✅ Password updated for ${email}`)
    console.log(`Password: ${password}`)
    
    process.exit(0)
  } catch (error) {
    console.error('Error:', error)
    process.exit(1)
  }
}

resetPassword()

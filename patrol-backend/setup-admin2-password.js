// Setup Admin 2 Password for Testing
import bcrypt from 'bcrypt'
import pkg from 'pg'
const { Client } = pkg

async function setupAdmin2() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    database: 'patrol_dashboard',
    user: 'admin',
    password: 'admin123'
  })
  
  try {
    await client.connect()
    console.log('Connected to database\n')
    
    // Check current admin 2 state
    const checkResult = await client.query(
      'SELECT id, email, role, name FROM admins WHERE id = 7'
    )
    
    if (checkResult.rows.length === 0) {
      console.log('❌ Admin 2 (id=7) not found')
      process.exit(1)
    }
    
    const admin2 = checkResult.rows[0]
    console.log('Admin 2 found:')
    console.log(`  ID: ${admin2.id}`)
    console.log(`  Email: ${admin2.email}`)
    console.log(`  Role: ${admin2.role}`)
    console.log(`  Name: ${admin2.name || '(not set)'}\n`)
    
    // Set password
    const password = 'testpassword123'
    const hashedPassword = await bcrypt.hash(password, 10)
    
    await client.query(
      'UPDATE admins SET password = $1, name = $2 WHERE id = 7',
      [hashedPassword, 'Admin 2 Test']
    )
    
    console.log('✅ Password set for Admin 2')
    console.log(`   Email: ${admin2.email}`)
    console.log(`   Password: ${password}`)
    console.log(`   Name: Admin 2 Test\n`)
    
    console.log('Admin 2 is ready for testing!')
    
  } catch (error) {
    console.error('Error:', error.message)
    process.exit(1)
  } finally {
    await client.end()
  }
}

setupAdmin2()

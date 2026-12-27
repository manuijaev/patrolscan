// Debug test for open rounds generation
import dotenv from 'dotenv'
import { testConnection } from './src/db/config.js'
import { getAllAdmins, getAllCheckpoints } from './src/db/models/index.js'
import ScheduleConfig from './src/db/models/ScheduleConfig.js'
import { generateOpenRounds } from './src/utils/rounds.js'
import sequelize from './src/db/config.js'

dotenv.config()

async function debugTest() {
  console.log('🔍 Debug: Open Rounds Generation\n')
  
  await testConnection()
  
  const admins = await getAllAdmins()
  console.log(`Found ${admins.length} admins`)
  
  // Use admin ID 1 (the one the test uses)
  const admin = admins.find(a => a.id === 1)
  if (!admin) {
    console.log('Admin ID 1 not found')
    return
  }
  
  console.log(`Admin ${admin.id} (${admin.email}) - Mode: ${admin.patrolMode}`)
  
  const scheduleConfig = await ScheduleConfig.findOne({
    where: { adminId: admin.id }
  })
  
  if (!scheduleConfig) {
    console.log('No schedule config found')
    return
  }
  
  console.log(`Schedule: ${scheduleConfig.startTime} - ${scheduleConfig.endTime}, every ${scheduleConfig.frequencyMinutes} min`)
  
  const allCheckpoints = await getAllCheckpoints()
  console.log(`\nTotal checkpoints: ${allCheckpoints.length}`)
  
  const adminCheckpoints = allCheckpoints.filter(cp => cp.created_by === admin.id || cp.created_by === null)
  console.log(`Admin ${admin.id} checkpoints: ${adminCheckpoints.length}`)
  adminCheckpoints.forEach(cp => {
    console.log(`  - ${cp.id} (${cp.name}) created_by: ${cp.created_by}`)
  })
  
  // Try to generate open rounds
  const transaction = await sequelize.transaction()
  
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    
    console.log(`\nGenerating open rounds from ${today.toISOString()} to ${tomorrow.toISOString()}`)
    
    const openRounds = await generateOpenRounds(
      admin.id,
      scheduleConfig,
      today,
      tomorrow,
      transaction
    )
    
    console.log(`\nGenerated ${openRounds.length} open rounds`)
    
    await transaction.rollback()
  } catch (error) {
    await transaction.rollback()
    console.error('Error:', error.message)
    console.error(error.stack)
  }
  
  process.exit(0)
}

debugTest()

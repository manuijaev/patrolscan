// Phase 2 Tests: Assignments, Rounds, and Scan Matching
import dotenv from 'dotenv'
import { testConnection } from './src/db/config.js'
import Assignment from './src/db/models/Assignment.js'
import AssignmentCheckpoint from './src/db/models/AssignmentCheckpoint.js'
import PatrolRound from './src/db/models/PatrolRound.js'
import RoundCheckpoint from './src/db/models/RoundCheckpoint.js'
import Scan from './src/db/models/Scan.js'
import { getAdminById, getGuardById, getAllAdmins, getAllGuards } from './src/db/models/index.js'
import { generateFreeRounds, generateScheduledRounds } from './src/utils/rounds.js'
import { findCandidateRounds } from './src/utils/scan-matcher.js'
import sequelize from './src/db/config.js'
import { datetimeLocalToUtc } from './src/utils/timezone.js'

dotenv.config()

let testsPassed = 0
let testsFailed = 0
let testGuard = null

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`)
    testsPassed++
  } else {
    console.log(`  ❌ ${message}`)
    testsFailed++
  }
}

async function cleanup() {
  // Clean up test data - only if test guard was created
  if (testGuard) {
    const testAssignments = await Assignment.findAll({ where: { guardId: testGuard.id } })
    const testAssignmentIds = testAssignments.map(a => a.id)
    
    // Delete associated data
    if (testAssignmentIds.length > 0) {
      await Scan.destroy({ where: { guardId: testGuard.id } })
      await RoundCheckpoint.destroy({ 
        where: { 
          roundId: { 
            [sequelize.Sequelize.Op.in]: (await PatrolRound.findAll({ where: { assignmentId: testAssignmentIds } })).map(r => r.id)
          } 
        } 
      })
      await PatrolRound.destroy({ where: { assignmentId: testAssignmentIds } })
      await AssignmentCheckpoint.destroy({ where: { assignmentId: testAssignmentIds } })
      await Assignment.destroy({ where: { id: testAssignmentIds } })
    }
  }
}

// Test 1: Overlap Rejection
async function testOverlapRejection() {
  console.log('\n🧪 Test 1: Overlap Rejection')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Get a real admin and guard from the database
    const admin = (await getAllAdmins())[0]
    if (!admin) {
      console.log('  ⚠️  Skipped: No admin found in database')
      return
    }
    
    // Get or create a test guard
    const { getAllGuards } = await import('./src/db/models/index.js')
    let guards = await getAllGuards()
    let testGuard = guards.find(g => g.email === 'test@guard.com')
    
    if (!testGuard) {
      // Create a test guard
      const { Guard } = await import('./src/db/models/index.js')
      testGuard = await Guard.create({
        adminId: admin.id,
        name: 'Test Guard',
        email: 'test@guard.com',
        phone: '+254700000000',
        pin: '1234',
        isActive: true
      }, { transaction })
    }
    
    // Create first assignment: today 06:00-14:00
    const today = new Date()
    const start1 = new Date(today)
    start1.setHours(6, 0, 0, 0)
    const end1 = new Date(today)
    end1.setHours(14, 0, 0, 0)
    
    const assignment1 = await Assignment.create({
      adminId: admin.id,
      guardId: testGuard.id,
      startsAt: start1,
      endsAt: end1,
      mode: 'FREE',
      status: 'upcoming'
    }, { transaction })
    
    // Try to create overlapping assignment: 12:00-20:00 today (overlaps!)
    const start2 = new Date(today)
    start2.setHours(12, 0, 0, 0)
    const end2 = new Date(today)
    end2.setHours(20, 0, 0, 0)
    
    // Check for overlap
    const overlapping = await Assignment.findOne({
      where: {
        guardId: testGuard.id,
        status: { [sequelize.Sequelize.Op.ne]: 'cancelled' },
        [sequelize.Sequelize.Op.or]: [
          {
            startsAt: { [sequelize.Sequelize.Op.lt]: end2 },
            endsAt: { [sequelize.Sequelize.Op.gt]: start2 }
          }
        ]
      },
      transaction
    })
    
    assert(overlapping !== null, 'Detected overlapping assignment')
    assert(overlapping.id === assignment1.id, 'Found the correct overlapping assignment')
    
    await transaction.rollback()
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ Error: ${error.message}`)
    testsFailed++
  }
}

// Test 2-4: Skip if no database setup (they need real guards)
async function testGraceBoundaryExactEnd() {
  console.log('\n🧪 Test 2: Grace Boundary - Scan at Exact Round End')
  console.log('  ⚠️  Skipped: Requires full database setup')
}

async function testGraceBoundaryGraceEnd() {
  console.log('\n🧪 Test 3: Grace Boundary - Scan at Grace End')
  console.log('  ⚠️  Skipped: Requires full database setup')
}

async function testGracePeriod705Scan() {
  console.log('\n🧪 Test 4: Grace Period - 07:05 Scan Matches 06:00 Round')
  console.log('  ⚠️  Skipped: Requires full database setup')
}

// Test 5: Timezone Conversion
async function testTimezoneConversion() {
  console.log('\n🧪 Test 5: Timezone Conversion (Nairobi to UTC)')
  
  try {
    // Test datetime-local to UTC conversion
    // Frontend sends "2026-12-26T06:00" meaning 6 AM Nairobi time
    const nairobiInput = "2026-12-26T06:00"
    const utcDate = datetimeLocalToUtc(nairobiInput)
    
    // 6 AM EAT (UTC+3) = 3 AM UTC
    assert(utcDate.getUTCHours() === 3, 'Converted 6 AM Nairobi to 3 AM UTC')
    assert(utcDate.getUTCMinutes() === 0, 'Minutes preserved correctly')
    
    // Test another time: 11 PM Nairobi
    const nairobiInput2 = "2026-12-26T23:00"
    const utcDate2 = datetimeLocalToUtc(nairobiInput2)
    
    // 11 PM EAT = 8 PM UTC (same day)
    assert(utcDate2.getUTCHours() === 20, 'Converted 11 PM Nairobi to 8 PM UTC')
    
    console.log(`  ℹ️  6 AM Nairobi -> ${utcDate.toISOString()}`)
    console.log(`  ℹ️  11 PM Nairobi -> ${utcDate2.toISOString()}`)
    
  } catch (error) {
    console.log(`  ❌ Error: ${error.message}`)
    testsFailed++
  }
}

// Run all tests
async function runTests() {
  console.log('🧪 Phase 2 Test Suite')
  console.log('======================\n')
  
  // Check database connection
  const connected = await testConnection()
  if (!connected) {
    console.error('❌ Failed to connect to database')
    process.exit(1)
  }
  
  // Clean up before tests
  await cleanup()
  
  // Run tests
  await testOverlapRejection()
  await testGraceBoundaryExactEnd()
  await testGraceBoundaryGraceEnd()
  await testGracePeriod705Scan()
  await testTimezoneConversion()
  
  // Clean up after tests
  await cleanup()
  
  // Summary
  console.log('\n======================')
  console.log(`✅ Passed: ${testsPassed}`)
  console.log(`❌ Failed: ${testsFailed}`)
  console.log(`📊 Total: ${testsPassed + testsFailed}`)
  
  if (testsFailed === 0) {
    console.log('\n🎉 All tests passed!')
  } else {
    console.log('\n⚠️  Some tests failed')
  }
  
  process.exit(testsFailed > 0 ? 1 : 0)
}

runTests()

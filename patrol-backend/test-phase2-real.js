// Phase 2 Real Database Tests: Assignments, Rounds, and Scan Matching
import dotenv from 'dotenv'
import { testConnection } from './src/db/config.js'
import Assignment from './src/db/models/Assignment.js'
import AssignmentCheckpoint from './src/db/models/AssignmentCheckpoint.js'
import PatrolRound from './src/db/models/PatrolRound.js'
import RoundCheckpoint from './src/db/models/RoundCheckpoint.js'
import Scan from './src/db/models/Scan.js'
import Guard from './src/db/models/Guard.js'
import Checkpoint from './src/db/models/Checkpoint.js'
import ScheduleConfig from './src/db/models/ScheduleConfig.js'
import { getAllAdmins, getGuardById } from './src/db/models/index.js'
import { generateFreeRounds, generateScheduledRounds } from './src/utils/rounds.js'
import { findCandidateRounds } from './src/utils/scan-matcher.js'
import { datetimeLocalToUtc } from './src/utils/timezone.js'
import sequelize from './src/db/config.js'

dotenv.config()

let testsPassed = 0
let testsFailed = 0
let testsSkipped = 0
let testGuard = null
let testCheckpoint = null
let adminId = null

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`)
    testsPassed++
    return true
  } else {
    console.log(`  ❌ FAILED: ${message}`)
    testsFailed++
    return false
  }
}

function skip(message) {
  console.log(`  ⏭️  SKIPPED: ${message}`)
  testsSkipped++
}

async function setupTestData() {
  // Get first admin
  const admins = await getAllAdmins()
  if (!admins || admins.length === 0) {
    throw new Error('No admin found in database. Please run seed first.')
  }
  adminId = admins[0].id
  
  // Clean up any existing test data first
  await Guard.destroy({ where: { name: 'Test Phase2 Guard' }, force: true })
  await Checkpoint.destroy({ where: { id: 'test-phase2-cp' }, force: true })
  
  // Wait a moment for cleanup to complete
  await new Promise(resolve => setTimeout(resolve, 100))
  
  // Create test guard
  testGuard = await Guard.create({
    name: 'Test Phase2 Guard',
    pin: '1234',
    role: 'guard',
    isActive: true
  })
  
  // Create test checkpoint
  testCheckpoint = await Checkpoint.create({
    id: 'test-phase2-cp',
    name: 'Test Phase2 Checkpoint',
    location: 'Test Location',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  console.log(`\n📋 Test Data Setup:`)
  console.log(`   Admin ID: ${adminId}`)
  console.log(`   Test Guard: ${testGuard.name} (ID: ${testGuard.id})`)
  console.log(`   Test Checkpoint: ${testCheckpoint.name} (ID: ${testCheckpoint.id})`)
}

async function cleanup() {
  if (!testGuard) return
  
  // Delete in reverse order of dependencies
  const testAssignments = await Assignment.findAll({ where: { guardId: testGuard.id } })
  const testAssignmentIds = testAssignments.map(a => a.id)
  
  if (testAssignmentIds.length > 0) {
    const testRounds = await PatrolRound.findAll({ where: { assignmentId: testAssignmentIds } })
    const testRoundIds = testRounds.map(r => r.id)
    
    if (testRoundIds.length > 0) {
      await RoundCheckpoint.destroy({ where: { roundId: testRoundIds } })
    }
    
    await Scan.destroy({ where: { guardId: testGuard.id } })
    await PatrolRound.destroy({ where: { assignmentId: testAssignmentIds } })
    await AssignmentCheckpoint.destroy({ where: { assignmentId: testAssignmentIds } })
    await Assignment.destroy({ where: { id: testAssignmentIds } })
  }
  
  // Also clean up temporary test guards created during tests
  await Guard.destroy({ where: { name: { [sequelize.Sequelize.Op.like]: 'Test Guard%' } } })
}

// Test 1: Timezone Conversion
async function testTimezoneConversion() {
  console.log('\n🧪 Test 1: Timezone Conversion (Nairobi to UTC)')
  
  try {
    // Test datetime-local to UTC conversion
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
    
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 2: Overlap Rejection
async function testOverlapRejection() {
  console.log('\n🧪 Test 2: Overlap Rejection')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create first assignment: today 06:00-14:00
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const start1 = new Date(today)
    start1.setHours(6, 0, 0, 0)
    const end1 = new Date(today)
    end1.setHours(14, 0, 0, 0)
    
    const assignment1 = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: start1,
      endsAt: end1,
      mode: 'FREE',
      status: 'upcoming'
    }, { transaction })
    
    assert(assignment1.id !== null, 'Created first assignment')
    
    // Try to create overlapping assignment: 12:00-20:00 today (overlaps!)
    const start2 = new Date(today)
    start2.setHours(12, 0, 0, 0)
    const end2 = new Date(today)
    end2.setHours(20, 0, 0, 0)
    
    // Check for overlap using the same logic as the controller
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
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 3: Grace Boundary - Scan at exact round end
async function testGraceBoundaryExactEnd() {
  console.log('\n🧪 Test 3: Grace Boundary - Scan at Exact Round End')
  
  try {
    // Create a round: 07:00-08:00, grace 10 min
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const roundStart = new Date(today)
    roundStart.setHours(7, 0, 0, 0)
    const roundEnd = new Date(today)
    roundEnd.setHours(8, 0, 0, 0)
    
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: roundStart,
      endsAt: roundEnd,
      mode: 'FREE',
      status: 'in_progress'
    })
    
    const round = await PatrolRound.create({
      adminId,
      assignmentId: assignment.id,
      startsAt: roundStart,
      endsAt: roundEnd,
      graceMinutes: 10,
      status: 'pending'
    })
    
    await RoundCheckpoint.create({
      roundId: round.id,
      checkpointId: String(testCheckpoint.id),
      scanId: null,
      onTime: null,
      scannedAt: null
    })
    
    // Scan exactly at 08:00 (round end)
    const scanTime = new Date(roundEnd)
    
    // Find matching round (data is already committed, no transaction needed)
    const candidates = await findCandidateRounds(
      testGuard.id,
      String(testCheckpoint.id),
      scanTime,
      adminId
    )
    
    if (candidates.length === 0) {
      console.log(`  ℹ️  No candidates found. Debug info:`)
      console.log(`     Guard ID: ${testGuard.id}, Checkpoint: ${testCheckpoint.id}`)
      console.log(`     Scan time: ${scanTime.toISOString()}`)
      console.log(`     Round: ${roundStart.toISOString()} - ${roundEnd.toISOString()}`)
    }
    
    assert(candidates.length > 0, 'Found matching round for scan at exact round end')
    if (candidates.length > 0) {
      assert(candidates[0].round.id === round.id, 'Matched the correct round')
      assert(candidates[0].isOnTime === false, 'Scan marked as late (not on-time)')
    }
    
    // Cleanup
    await RoundCheckpoint.destroy({ where: { roundId: round.id } })
    await PatrolRound.destroy({ where: { id: round.id } })
    await Assignment.destroy({ where: { id: assignment.id } })
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 4: Grace Boundary - Scan at grace end (should go to next round)
async function testGraceBoundaryGraceEnd() {
  console.log('\n🧪 Test 4: Grace Boundary - Scan at Grace End')
  
  try {
    // Create two consecutive rounds
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const round1Start = new Date(today)
    round1Start.setHours(7, 0, 0, 0)
    const round1End = new Date(today)
    round1End.setHours(8, 0, 0, 0)
    
    const round2Start = new Date(today)
    round2Start.setHours(8, 0, 0, 0)
    const round2End = new Date(today)
    round2End.setHours(9, 0, 0, 0)
    
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: round1Start,
      endsAt: round2End,
      mode: 'SCHEDULED',
      status: 'in_progress'
    })
    
    const round1 = await PatrolRound.create({
      adminId,
      assignmentId: assignment.id,
      startsAt: round1Start,
      endsAt: round1End,
      graceMinutes: 10,
      status: 'pending'
    })
    
    const round2 = await PatrolRound.create({
      adminId,
      assignmentId: assignment.id,
      startsAt: round2Start,
      endsAt: round2End,
      graceMinutes: 10,
      status: 'pending'
    })
    
    await RoundCheckpoint.create({
      roundId: round1.id,
      checkpointId: String(testCheckpoint.id)
    })
    
    await RoundCheckpoint.create({
      roundId: round2.id,
      checkpointId: String(testCheckpoint.id)
    })
    
    // Scan at exactly 08:10 (grace end for round1, start of round2 grace)
    const scanTime = new Date(round1End)
    scanTime.setMinutes(scanTime.getMinutes() + 10)
    
    // Find matching round
    const candidates = await findCandidateRounds(
      testGuard.id,
      String(testCheckpoint.id),
      scanTime,
      adminId
    )
    
    assert(candidates.length > 0, 'Found matching round for scan at grace end')
    if (candidates.length > 0) {
      // Should match round2 (on-time), not round1 (outside grace)
      assert(candidates[0].round.id === round2.id, 'Matched round2 (not round1)')
      assert(candidates[0].isOnTime === true, 'Scan marked as on-time for round2')
    }
    
    // Cleanup
    await RoundCheckpoint.destroy({ where: { roundId: [round1.id, round2.id] } })
    await PatrolRound.destroy({ where: { id: [round1.id, round2.id] } })
    await Assignment.destroy({ where: { id: assignment.id } })
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 5: 07:05 scan matches 06:00 round (not 07:00)
async function testGracePeriod705Scan() {
  console.log('\n🧪 Test 5: Grace Period - 07:05 Scan Matches 06:00 Round')
  
  try {
    // Create two consecutive rounds
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const round1Start = new Date(today)
    round1Start.setHours(6, 0, 0, 0)
    const round1End = new Date(today)
    round1End.setHours(7, 0, 0, 0)
    
    const round2Start = new Date(today)
    round2Start.setHours(7, 0, 0, 0)
    const round2End = new Date(today)
    round2End.setHours(8, 0, 0, 0)
    
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: round1Start,
      endsAt: round2End,
      mode: 'SCHEDULED',
      status: 'in_progress'
    })
    
    const round1 = await PatrolRound.create({
      adminId,
      assignmentId: assignment.id,
      startsAt: round1Start,
      endsAt: round1End,
      graceMinutes: 10,
      status: 'pending'
    })
    
    const round2 = await PatrolRound.create({
      adminId,
      assignmentId: assignment.id,
      startsAt: round2Start,
      endsAt: round2End,
      graceMinutes: 10,
      status: 'pending'
    })
    
    await RoundCheckpoint.create({
      roundId: round1.id,
      checkpointId: String(testCheckpoint.id)
    })
    
    await RoundCheckpoint.create({
      roundId: round2.id,
      checkpointId: String(testCheckpoint.id)
    })
    
    // Scan at 07:05
    const scanTime = new Date(round2Start)
    scanTime.setMinutes(5)
    
    // Find matching round
    const candidates = await findCandidateRounds(
      testGuard.id,
      String(testCheckpoint.id),
      scanTime,
      adminId
    )
    
    assert(candidates.length > 0, 'Found matching round for 07:05 scan')
    if (candidates.length > 0) {
      assert(candidates[0].round.id === round1.id, 'Matched round1 (06:00-07:00), not round2')
      assert(candidates[0].isOnTime === false, 'Scan marked as late (within grace)')
    }
    
    // Cleanup
    await RoundCheckpoint.destroy({ where: { roundId: [round1.id, round2.id] } })
    await PatrolRound.destroy({ where: { id: [round1.id, round2.id] } })
    await Assignment.destroy({ where: { id: assignment.id } })
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 6: Reassignment before shift starts
async function testReassignmentBeforeShift() {
  console.log('\n🧪 Test 6: Reassignment Before Shift Starts')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create a second test guard
    const guard2 = await Guard.create({
      name: 'Test Guard 2',
      pin: '5678',
      role: 'guard',
      isActive: true
    }, { transaction })
    
    // Create assignment that starts in the future
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(6, 0, 0, 0)
    const tomorrowEnd = new Date(tomorrow)
    tomorrowEnd.setHours(14, 0, 0, 0)
    
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: tomorrow,
      endsAt: tomorrowEnd,
      mode: 'FREE',
      status: 'upcoming'
    }, { transaction })
    
    await AssignmentCheckpoint.create({
      assignmentId: assignment.id,
      checkpointId: String(testCheckpoint.id)
    }, { transaction })
    
    // Generate rounds
    await generateFreeRounds(assignment, [String(testCheckpoint.id)], transaction)
    
    const roundsBefore = await PatrolRound.count({
      where: { assignmentId: assignment.id, status: 'pending' },
      transaction
    })
    
    assert(roundsBefore > 0, 'Created rounds for original assignment')
    
    // Reassign to guard2
    await assignment.update({
      guardId: guard2.id,
      notes: 'Reassigned before shift started'
    }, { transaction })
    
    // Cancel old rounds
    await PatrolRound.update(
      { status: 'cancelled' },
      { where: { assignmentId: assignment.id }, transaction }
    )
    
    // Regenerate rounds
    await generateFreeRounds(assignment, [String(testCheckpoint.id)], transaction)
    
    const roundsAfter = await PatrolRound.count({
      where: { assignmentId: assignment.id, status: 'pending' },
      transaction
    })
    
    assert(assignment.guardId === guard2.id, 'Assignment reassigned to new guard')
    assert(roundsAfter > 0, 'New rounds generated for new guard')
    
    await transaction.rollback()
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Test 7: Reassignment during SCHEDULED shift (split at slot boundary)
async function testReassignmentDuringScheduledShift() {
  console.log('\n🧪 Test 7: Reassignment During SCHEDULED Shift (Split at Slot)')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create schedule config
    const scheduleConfig = {
      startTime: '06:00',
      endTime: '18:00',
      frequencyMinutes: 60,
      graceMinutes: 10
    }
    
    // Create a second test guard
    const guard2 = await Guard.create({
      name: 'Test Guard 3',
      pin: '9012',
      role: 'guard',
      isActive: true
    }, { transaction })
    
    // Create assignment that is currently in progress
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const start = new Date(today)
    start.setHours(6, 0, 0, 0)
    const end = new Date(today)
    end.setHours(18, 0, 0, 0)
    
    // Simulate current time is 09:30 (middle of 09:00-10:00 slot)
    const now = new Date(today)
    now.setHours(9, 30, 0, 0)
    
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: start,
      endsAt: end,
      mode: 'SCHEDULED',
      scheduleSnapshot: scheduleConfig,
      status: 'in_progress'
    }, { transaction })
    
    await AssignmentCheckpoint.create({
      assignmentId: assignment.id,
      checkpointId: String(testCheckpoint.id)
    }, { transaction })
    
    // Generate rounds (12 hourly slots from 06:00 to 18:00)
    await generateScheduledRounds(assignment, [String(testCheckpoint.id)], scheduleConfig, transaction)
    
    const totalRounds = await PatrolRound.count({
      where: { assignmentId: assignment.id },
      transaction
    })
    
    assert(totalRounds === 12, `Generated 12 rounds (got ${totalRounds})`)
    
    // Find next slot boundary after 09:30 (should be 10:00)
    const nextSlotStart = new Date(today)
    nextSlotStart.setHours(10, 0, 0, 0)
    
    // Split the assignment at 10:00
    await assignment.update({
      endsAt: nextSlotStart,
      status: 'partial'
    }, { transaction })
    
    // Cancel future rounds
    await PatrolRound.update(
      { status: 'cancelled' },
      {
        where: {
          assignmentId: assignment.id,
          startsAt: { [sequelize.Sequelize.Op.gte]: nextSlotStart }
        },
        transaction
      }
    )
    
    const cancelledCount = await PatrolRound.count({
      where: {
        assignmentId: assignment.id,
        status: 'cancelled'
      },
      transaction
    })
    
    // Should cancel 8 rounds (10:00-18:00)
    assert(cancelledCount === 8, `Cancelled 8 future rounds (got ${cancelledCount})`)
    
    // Create new assignment for guard2 from 10:00 to 18:00
    const newAssignment = await Assignment.create({
      adminId,
      guardId: guard2.id,
      startsAt: nextSlotStart,
      endsAt: end,
      mode: 'SCHEDULED',
      scheduleSnapshot: scheduleConfig,
      status: 'upcoming',
      replacesAssignmentId: assignment.id
    }, { transaction })
    
    await AssignmentCheckpoint.create({
      assignmentId: newAssignment.id,
      checkpointId: String(testCheckpoint.id)
    }, { transaction })
    
    // Generate rounds for new assignment (8 hourly slots from 10:00 to 18:00)
    await generateScheduledRounds(newAssignment, [String(testCheckpoint.id)], scheduleConfig, transaction)
    
    const newRounds = await PatrolRound.count({
      where: { assignmentId: newAssignment.id },
      transaction
    })
    
    assert(newRounds === 8, `Generated 8 rounds for new assignment (got ${newRounds})`)
    assert(newAssignment.guardId === guard2.id, 'New assignment for new guard')
    
    await transaction.rollback()
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ FAILED: ${error.message}`)
    testsFailed++
  }
}

// Run all tests
async function runTests() {
  console.log('🧪 Phase 2 Real Database Test Suite')
  console.log('====================================\n')
  
  // Check database connection
  const connected = await testConnection()
  if (!connected) {
    console.error('❌ Failed to connect to database')
    process.exit(1)
  }
  
  try {
    // Setup test data
    await setupTestData()
    
    // Clean up before tests
    await cleanup()
    
    // Run tests
    await testTimezoneConversion()
    await testOverlapRejection()
    await testGraceBoundaryExactEnd()
    await testGraceBoundaryGraceEnd()
    await testGracePeriod705Scan()
    await testReassignmentBeforeShift()
    await testReassignmentDuringScheduledShift()
    
    // Clean up after tests
    await cleanup()
    
  } catch (error) {
    console.error('\n❌ Test setup failed:', error.message)
    if (error.errors) {
      error.errors.forEach(e => console.error(`   - ${e.message}`))
    }
    console.error('\nStack:', error.stack)
    process.exit(1)
  }
  
  // Summary
  console.log('\n====================================')
  console.log(`✅ Passed: ${testsPassed}`)
  console.log(`❌ Failed: ${testsFailed}`)
  if (testsSkipped > 0) {
    console.log(`⏭️  Skipped: ${testsSkipped}`)
  }
  console.log(`📊 Total: ${testsPassed + testsFailed + testsSkipped}`)
  
  if (testsFailed === 0 && testsSkipped === 0) {
    console.log('\n🎉 All tests passed!')
  } else if (testsFailed === 0) {
    console.log(`\n⚠️  All executed tests passed (${testsSkipped} skipped)`)
  } else {
    console.log('\n⚠️  Some tests failed')
  }
  
  process.exit(testsFailed > 0 ? 1 : 0)
}

runTests()

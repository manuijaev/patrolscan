// Test: Rounds reconciliation safety - never modifies started rounds or rounds with scans
import dotenv from 'dotenv'
import { testConnection } from './src/db/config.js'
import Assignment from './src/db/models/Assignment.js'
import AssignmentCheckpoint from './src/db/models/AssignmentCheckpoint.js'
import PatrolRound from './src/db/models/PatrolRound.js'
import RoundCheckpoint from './src/db/models/RoundCheckpoint.js'
import ScheduleConfig from './src/db/models/ScheduleConfig.js'
import Guard from './src/db/models/Guard.js'
import Checkpoint from './src/db/models/Checkpoint.js'
import Scan from './src/db/models/Scan.js'
import { getAllAdmins } from './src/db/models/index.js'
import { generateOpenRounds, generateScheduledRounds } from './src/utils/rounds.js'
import sequelize from './src/db/config.js'
import { Op } from 'sequelize'

dotenv.config()

let adminId = null
let testGuard = null
let testCheckpoint1 = null
let testCheckpoint2 = null

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ ${message}`)
    return true
  } else {
    console.log(`  ❌ FAILED: ${message}`)
    return false
  }
}

async function setup() {
  const connected = await testConnection()
  if (!connected) {
    throw new Error('Database connection failed')
  }
  
  const admins = await getAllAdmins()
  if (!admins || admins.length === 0) {
    throw new Error('No admin found')
  }
  adminId = admins[0].id
  
  // Clean up
  await Guard.destroy({ where: { name: { [Op.like]: 'Test Safety%' } }, force: true })
  await Checkpoint.destroy({ where: { id: { [Op.in]: ['test-safety-cp1', 'test-safety-cp2'] } }, force: true })
  
  await new Promise(resolve => setTimeout(resolve, 100))
  
  // Create test data
  testGuard = await Guard.create({
    name: 'Test Safety Guard',
    pin: '1234',
    role: 'guard',
    isActive: true
  })
  
  testCheckpoint1 = await Checkpoint.create({
    id: 'test-safety-cp1',
    name: 'Test Safety CP1',
    location: 'Location 1',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  testCheckpoint2 = await Checkpoint.create({
    id: 'test-safety-cp2',
    name: 'Test Safety CP2',
    location: 'Location 2',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  console.log('\n📋 Test Setup:')
  console.log(`   Admin ID: ${adminId}`)
  console.log(`   Test Guard: ${testGuard.name} (ID: ${testGuard.id})`)
  console.log(`   Test Checkpoints: ${testCheckpoint1.id}, ${testCheckpoint2.id}`)
}

async function cleanup() {
  if (!testGuard) return
  
  const testAssignments = await Assignment.findAll({ where: { guardId: testGuard.id } })
  const testAssignmentIds = testAssignments.map(a => a.id)
  
  if (testAssignmentIds.length > 0) {
    const testRounds = await PatrolRound.findAll({ where: { assignmentId: testAssignmentIds } })
    const testRoundIds = testRounds.map(r => r.id)
    
    if (testRoundIds.length > 0) {
      await Scan.destroy({ where: { guardId: testGuard.id } })
      await RoundCheckpoint.destroy({ where: { roundId: testRoundIds } })
    }
    
    await PatrolRound.destroy({ where: { assignmentId: testAssignmentIds } })
    await AssignmentCheckpoint.destroy({ where: { assignmentId: testAssignmentIds } })
    await Assignment.destroy({ where: { id: testAssignmentIds } })
  }
  
  // Clean up open rounds
  const testOpenRounds = await PatrolRound.findAll({
    where: {
      adminId,
      assignmentId: null
    }
  })
  const testOpenRoundIds = testOpenRounds.map(r => r.id)
  
  if (testOpenRoundIds.length > 0) {
    await RoundCheckpoint.destroy({ where: { roundId: testOpenRoundIds } })
    await PatrolRound.destroy({ where: { id: testOpenRoundIds } })
  }
  
  await Guard.destroy({ where: { name: { [Op.like]: 'Test Safety%' } } })
  await Checkpoint.destroy({ where: { id: { [Op.in]: ['test-safety-cp1', 'test-safety-cp2'] } } })
}

// Test 1: Never modify rounds that have already started
async function testNeverModifyStartedRounds() {
  console.log('\n🧪 Test 1: Never Modify Rounds That Have Started')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create schedule config
    const scheduleConfig = {
      startTime: '06:00',
      endTime: '18:00',
      frequencyMinutes: 60,
      graceMinutes: 10
    }
    
    await ScheduleConfig.destroy({ where: { adminId }, transaction })
    await ScheduleConfig.create({
      adminId,
      ...scheduleConfig
    }, { transaction })
    
    // Create an open round that started 1 hour ago
    const oneHourAgo = new Date()
    oneHourAgo.setHours(oneHourAgo.getHours() - 1, 0, 0, 0)
    const twoHoursLater = new Date(oneHourAgo)
    twoHoursLater.setHours(twoHoursLater.getHours() + 1)
    
    const startedRound = await PatrolRound.create({
      adminId,
      assignmentId: null,
      startsAt: oneHourAgo,
      endsAt: twoHoursLater,
      graceMinutes: 10,
      status: 'pending'
    }, { transaction })
    
    await RoundCheckpoint.create({
      roundId: startedRound.id,
      checkpointId: testCheckpoint1.id,
      scanId: null
    }, { transaction })
    
    const checkpointCountBefore = await RoundCheckpoint.count({
      where: { roundId: startedRound.id },
      transaction
    })
    
    // Run reconciliation
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    
    await generateOpenRounds(adminId, scheduleConfig, today, tomorrow, transaction)
    
    // Check that the started round was NOT modified
    const checkpointCountAfter = await RoundCheckpoint.count({
      where: { roundId: startedRound.id },
      transaction
    })
    
    const roundStillExists = await PatrolRound.findByPk(startedRound.id, { transaction })
    
    assert(roundStillExists !== null, 'Started round still exists')
    assert(checkpointCountBefore === checkpointCountAfter, `Started round checkpoints unchanged (before: ${checkpointCountBefore}, after: ${checkpointCountAfter})`)
    
    await transaction.rollback()
    return true
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ FAILED: ${error.message}`)
    return false
  }
}

// Test 2: Never modify rounds that have scans
async function testNeverModifyRoundsWithScans() {
  console.log('\n🧪 Test 2: Never Modify Rounds With Scans')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create schedule config
    const scheduleConfig = {
      startTime: '06:00',
      endTime: '18:00',
      frequencyMinutes: 60,
      graceMinutes: 10
    }
    
    await ScheduleConfig.destroy({ where: { adminId }, transaction })
    await ScheduleConfig.create({
      adminId,
      ...scheduleConfig
    }, { transaction })
    
    // Create an open round in the future with a scan
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(10, 0, 0, 0)
    const tomorrowEnd = new Date(tomorrow)
    tomorrowEnd.setHours(11, 0, 0, 0)
    
    const roundWithScan = await PatrolRound.create({
      adminId,
      assignmentId: null,
      startsAt: tomorrow,
      endsAt: tomorrowEnd,
      graceMinutes: 10,
      status: 'pending'
    }, { transaction })
    
    // Create a scan for this round
    const scan = await Scan.create({
      id: `scan-test-safety-${Date.now()}`,
      guardId: testGuard.id,
      checkpointId: testCheckpoint1.id,
      scannedAt: new Date(),
      latitude: -1.286389,
      longitude: 36.817223
    }, { transaction })
    
    await RoundCheckpoint.create({
      roundId: roundWithScan.id,
      checkpointId: testCheckpoint1.id,
      scanId: scan.id,
      scannedAt: scan.scannedAt,
      onTime: true
    }, { transaction })
    
    const checkpointCountBefore = await RoundCheckpoint.count({
      where: { roundId: roundWithScan.id },
      transaction
    })
    
    // Run reconciliation
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const dayAfterTomorrow = new Date(today)
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2)
    
    await generateOpenRounds(adminId, scheduleConfig, today, dayAfterTomorrow, transaction)
    
    // Check that the round with scan was NOT modified
    const checkpointCountAfter = await RoundCheckpoint.count({
      where: { roundId: roundWithScan.id },
      transaction
    })
    
    const roundStillExists = await PatrolRound.findByPk(roundWithScan.id, { transaction })
    const scanStillLinked = await RoundCheckpoint.findOne({
      where: {
        roundId: roundWithScan.id,
        scanId: scan.id
      },
      transaction
    })
    
    assert(roundStillExists !== null, 'Round with scan still exists')
    assert(scanStillLinked !== null, 'Scan still linked to round')
    assert(checkpointCountBefore === checkpointCountAfter, `Round checkpoints unchanged (before: ${checkpointCountBefore}, after: ${checkpointCountAfter})`)
    
    await transaction.rollback()
    return true
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ FAILED: ${error.message}`)
    return false
  }
}

// Test 3: Never delete checkpoints that have scans
async function testNeverDeleteScannedCheckpoints() {
  console.log('\n🧪 Test 3: Never Delete Checkpoints That Have Scans')
  
  const transaction = await sequelize.transaction()
  
  try {
    // Create schedule config
    const scheduleConfig = {
      startTime: '06:00',
      endTime: '18:00',
      frequencyMinutes: 60,
      graceMinutes: 10
    }
    
    await ScheduleConfig.destroy({ where: { adminId }, transaction })
    await ScheduleConfig.create({
      adminId,
      ...scheduleConfig
    }, { transaction })
    
    // Create an open round with 2 checkpoints
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(10, 0, 0, 0)
    const tomorrowEnd = new Date(tomorrow)
    tomorrowEnd.setHours(11, 0, 0, 0)
    
    const openRound = await PatrolRound.create({
      adminId,
      assignmentId: null,
      startsAt: tomorrow,
      endsAt: tomorrowEnd,
      graceMinutes: 10,
      status: 'pending'
    }, { transaction })
    
    // Add CP1 with a scan
    const scan = await Scan.create({
      id: `scan-test-safety-cp1-${Date.now()}`,
      guardId: testGuard.id,
      checkpointId: testCheckpoint1.id,
      scannedAt: new Date(),
      latitude: -1.286389,
      longitude: 36.817223
    }, { transaction })
    
    await RoundCheckpoint.create({
      roundId: openRound.id,
      checkpointId: testCheckpoint1.id,
      scanId: scan.id,
      scannedAt: scan.scannedAt,
      onTime: true
    }, { transaction })
    
    // Add CP2 without a scan
    await RoundCheckpoint.create({
      roundId: openRound.id,
      checkpointId: testCheckpoint2.id,
      scanId: null
    }, { transaction })
    
    // Now create an assignment with CP1 (which would normally remove CP1 from open rounds)
    const assignment = await Assignment.create({
      adminId,
      guardId: testGuard.id,
      startsAt: tomorrow,
      endsAt: tomorrowEnd,
      mode: 'SCHEDULED',
      scheduleSnapshot: scheduleConfig,
      status: 'upcoming'
    }, { transaction })
    
    await AssignmentCheckpoint.create({
      assignmentId: assignment.id,
      checkpointId: testCheckpoint1.id
    }, { transaction })
    
    // Run reconciliation - should NOT remove CP1 because it has a scan
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const dayAfterTomorrow = new Date(today)
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2)
    
    await generateOpenRounds(adminId, scheduleConfig, today, dayAfterTomorrow, transaction)
    
    // Check that CP1 (with scan) was NOT removed
    const cp1StillExists = await RoundCheckpoint.findOne({
      where: {
        roundId: openRound.id,
        checkpointId: testCheckpoint1.id
      },
      transaction
    })
    
    assert(cp1StillExists !== null, 'Checkpoint with scan was NOT removed')
    assert(cp1StillExists.scanId === scan.id, 'Scan linkage preserved')
    
    await transaction.rollback()
    return true
  } catch (error) {
    await transaction.rollback()
    console.log(`  ❌ FAILED: ${error.message}`)
    return false
  }
}

async function runTests() {
  console.log('🧪 Rounds Safety Test Suite')
  console.log('====================================')
  
  try {
    await setup()
    
    const test1 = await testNeverModifyStartedRounds()
    const test2 = await testNeverModifyRoundsWithScans()
    const test3 = await testNeverDeleteScannedCheckpoints()
    
    await cleanup()
    
    console.log('\n====================================')
    if (test1 && test2 && test3) {
      console.log('✅ All safety tests passed!')
    } else {
      console.log('❌ Some tests failed')
    }
    
    process.exit(test1 && test2 && test3 ? 0 : 1)
  } catch (error) {
    console.error('\n❌ Test setup/cleanup failed:', error.message)
    console.error(error.stack)
    process.exit(1)
  }
}

runTests()

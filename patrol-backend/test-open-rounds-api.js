// Test open rounds reconciliation via real API calls
import dotenv from 'dotenv'
import axios from 'axios'
import { testConnection } from './src/db/config.js'
import PatrolRound from './src/db/models/PatrolRound.js'
import RoundCheckpoint from './src/db/models/RoundCheckpoint.js'
import Assignment from './src/db/models/Assignment.js'
import AssignmentCheckpoint from './src/db/models/AssignmentCheckpoint.js'
import ScheduleConfig from './src/db/models/ScheduleConfig.js'
import Guard from './src/db/models/Guard.js'
import Checkpoint from './src/db/models/Checkpoint.js'
import { getAllAdmins } from './src/db/models/index.js'
import { Op } from 'sequelize'

dotenv.config()

const API_URL = 'http://localhost:5000/api'
let adminToken = null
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
    throw new Error(`Assertion failed: ${message}`)
  }
}

async function setup() {
  // Check database connection
  const connected = await testConnection()
  if (!connected) {
    throw new Error('Database connection failed')
  }
  
  // Get admin - find the one matching SUPER_ADMIN_EMAIL from env
  const admins = await getAllAdmins()
  if (!admins || admins.length === 0) {
    throw new Error('No admin found. Run seed first.')
  }
  
  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL
  const admin = admins.find(a => a.email === superAdminEmail) || admins[0]
  adminId = admin.id
  
  // Login to get token - use the env password
  try {
    const password = process.env.SUPER_ADMIN_PASSWORD
    console.log(`\n🔐 Attempting login with email: ${admin.email}`)
    
    const loginRes = await axios.post(`${API_URL}/auth/admin/login`, {
      email: admin.email,
      password: password
    })
    adminToken = loginRes.data.token
    console.log(`✅ Login successful`)
  } catch (error) {
    console.error(`❌ Login failed:`, error.response?.data)
    throw new Error(`Login failed: ${error.response?.data?.error || error.message}`)
  }
  
  // Clean up and create test data
  await Guard.destroy({ where: { name: 'Test Open Rounds Guard' }, force: true })
  await Checkpoint.destroy({ where: { id: { [Op.in]: ['test-or-cp1', 'test-or-cp2'] } }, force: true })
  
  await new Promise(resolve => setTimeout(resolve, 100))
  
  testGuard = await Guard.create({
    name: 'Test Open Rounds Guard',
    pin: '1234',
    role: 'guard',
    isActive: true
  })
  
  testCheckpoint1 = await Checkpoint.create({
    id: 'test-or-cp1',
    name: 'Test OR Checkpoint 1',
    location: 'Location 1',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  testCheckpoint2 = await Checkpoint.create({
    id: 'test-or-cp2',
    name: 'Test OR Checkpoint 2',
    location: 'Location 2',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  console.log('\n📋 Test Setup:')
  console.log(`   Admin ID: ${adminId}`)
  console.log(`   Test Guard: ${testGuard.name} (ID: ${testGuard.id})`)
  console.log(`   Test Checkpoint 1: ${testCheckpoint1.id}`)
  console.log(`   Test Checkpoint 2: ${testCheckpoint2.id}`)
}

async function cleanup() {
  if (!testGuard) return
  
  // Delete test assignments and their rounds
  const testAssignments = await Assignment.findAll({ where: { guardId: testGuard.id } })
  const testAssignmentIds = testAssignments.map(a => a.id)
  
  if (testAssignmentIds.length > 0) {
    const testRounds = await PatrolRound.findAll({ where: { assignmentId: testAssignmentIds } })
    const testRoundIds = testRounds.map(r => r.id)
    
    if (testRoundIds.length > 0) {
      await RoundCheckpoint.destroy({ where: { roundId: testRoundIds } })
    }
    
    await PatrolRound.destroy({ where: { assignmentId: testAssignmentIds } })
    await AssignmentCheckpoint.destroy({ where: { assignmentId: testAssignmentIds } })
    await Assignment.destroy({ where: { id: testAssignmentIds } })
  }
  
  // Clean up open rounds for test checkpoints
  const testRoundCheckpoints = await RoundCheckpoint.findAll({
    where: {
      checkpointId: { [Op.in]: ['test-or-cp1', 'test-or-cp2'] }
    }
  })
  
  const affectedRoundIds = [...new Set(testRoundCheckpoints.map(rc => rc.roundId))]
  
  if (affectedRoundIds.length > 0) {
    await RoundCheckpoint.destroy({
      where: {
        roundId: { [Op.in]: affectedRoundIds },
        checkpointId: { [Op.in]: ['test-or-cp1', 'test-or-cp2'] }
      }
    })
    
    // Delete empty open rounds
    for (const roundId of affectedRoundIds) {
      const checkpointCount = await RoundCheckpoint.count({ where: { roundId } })
      if (checkpointCount === 0) {
        await PatrolRound.destroy({ where: { id: roundId } })
      }
    }
  }
  
  await Guard.destroy({ where: { name: { [Op.like]: 'Test%Guard%' } } })
}

// Test: Open rounds reconciliation via API
async function testOpenRoundsReconciliation() {
  console.log('\n🧪 Test: Open Rounds Reconciliation via API')
  
  try {
    // Step 1: Set to SCHEDULED mode
    console.log('\n  Step 1: Setting to SCHEDULED mode...')
    await axios.put(`${API_URL}/settings/patrol`, {
      patrolMode: 'SCHEDULED',
      scheduleConfig: {
        startTime: '06:00',
        endTime: '18:00',
        frequencyMinutes: 60,
        graceMinutes: 10
      }
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    // Wait for open rounds generation
    await new Promise(resolve => setTimeout(resolve, 2000))
    
    // Check open rounds created for both test checkpoints
    let openRoundCheckpoints = await RoundCheckpoint.findAll({
      where: {
        checkpointId: { [Op.in]: ['test-or-cp1', 'test-or-cp2'] }
      }
    })
    
    if (openRoundCheckpoints.length > 0) {
      const roundIds = [...new Set(openRoundCheckpoints.map(rc => rc.roundId))]
      let openRounds = await PatrolRound.findAll({
        where: {
          id: { [Op.in]: roundIds },
          adminId,
          assignmentId: null,
          status: 'pending'
        }
      })
      
      const initialOpenRoundCount = openRounds.length
      console.log(`  ℹ️  Initial open rounds with test checkpoints: ${initialOpenRoundCount}`)
      assert(initialOpenRoundCount > 0, 'Initial open rounds created')
    } else {
      console.log(`  ℹ️  Initial open rounds with test checkpoints: 0`)
      assert(false, 'Initial open rounds created')
    }
    
    // Step 2: Create assignment for checkpoint 1 only
    console.log('\n  Step 2: Creating assignment for checkpoint 1...')
    // Create assignment for 6am-6pm Nairobi time tomorrow
    // The API expects datetime-local format (YYYY-MM-DDTHH:MM) interpreted as Nairobi time
    
    const now = new Date()
    const tomorrowDate = new Date(now)
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1)
    
    // Format as YYYY-MM-DDTHH:MM in Nairobi time (we'll hardcode 06:00 and 18:00)
    const year = tomorrowDate.getUTCFullYear()
    const month = String(tomorrowDate.getUTCMonth() + 1).padStart(2, '0')
    const day = String(tomorrowDate.getUTCDate()).padStart(2, '0')
    
    const startsAtLocal = `${year}-${month}-${day}T06:00`
    const endsAtLocal = `${year}-${month}-${day}T18:00`
    
    console.log(`  ℹ️  Assignment Nairobi time: ${startsAtLocal} to ${endsAtLocal}`)
    
    const createRes = await axios.post(`${API_URL}/assignments`, {
      guardId: testGuard.id,
      checkpointIds: [testCheckpoint1.id],
      startsAt: startsAtLocal,
      endsAt: endsAtLocal,
      notes: 'Test assignment'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    const assignmentId = createRes.data.assignment.id
    console.log(`  ℹ️  Created assignment ID: ${assignmentId}`)
    
    // Parse assignment times for UTC checking
    const [sDate, sTime] = startsAtLocal.split('T')
    const [eDate, eTime] = endsAtLocal.split('T')
    const tomorrow = new Date(`${sDate}T${sTime}:00+03:00`) // EAT = UTC+3
    const tomorrowEnd = new Date(`${eDate}T${eTime}:00+03:00`)
    
    // Wait for open rounds reconciliation (poll up to 5 seconds)
    console.log(`  ℹ️  Waiting for open rounds reconciliation...`)
    let roundsWithCp1 = -1
    let roundsWithCp2 = -1
    const maxWaitTime = 5000 // 5 seconds
    const pollInterval = 500 // 500ms
    const startTime = Date.now()
    
    while (Date.now() - startTime < maxWaitTime) {
      await new Promise(resolve => setTimeout(resolve, pollInterval))
      
      // Check that open rounds now only have checkpoint 2
      const openRounds = await PatrolRound.findAll({
        where: {
          adminId,
          assignmentId: null,
          startsAt: { [Op.gte]: tomorrow },
          endsAt: { [Op.lte]: tomorrowEnd }
        }
      })
      
      const openRoundIds = openRounds.map(r => r.id)
      
      roundsWithCp1 = await RoundCheckpoint.count({
        where: {
          roundId: { [Op.in]: openRoundIds },
          checkpointId: testCheckpoint1.id
        }
      })
      
      roundsWithCp2 = await RoundCheckpoint.count({
        where: {
          roundId: { [Op.in]: openRoundIds },
          checkpointId: testCheckpoint2.id
        }
      })
      
      // If CP1 is removed and CP2 remains, reconciliation is done
      if (roundsWithCp1 === 0 && roundsWithCp2 > 0) {
        break
      }
    }
    
    console.log(`  ℹ️  Open rounds with CP1 after assignment: ${roundsWithCp1}`)
    console.log(`  ℹ️  Open rounds with CP2 after assignment: ${roundsWithCp2}`)
    
    // Debug: Show which rounds still have CP1
    if (roundsWithCp1 > 0) {
      const cp1Checkpoints = await RoundCheckpoint.findAll({
        where: {
          checkpointId: testCheckpoint1.id
        }
      })
      
      const cp1RoundIds = cp1Checkpoints.map(rc => rc.roundId)
      
      const cp1OpenRounds = await PatrolRound.findAll({
        where: {
          id: { [Op.in]: cp1RoundIds },
          adminId,
          assignmentId: null,
          startsAt: { [Op.gte]: tomorrow },
          endsAt: { [Op.lte]: tomorrowEnd }
        }
      })
      
      console.log(`  ℹ️  Rounds that still have CP1:`)
      for (const round of cp1OpenRounds) {
        console.log(`      - Round ${round.id}: ${new Date(round.startsAt).toISOString()} to ${new Date(round.endsAt).toISOString()}`)
      }
      console.log(`  ℹ️  Assignment timeframe (UTC): ${tomorrow.toISOString()} to ${tomorrowEnd.toISOString()}`)
    }
    
    assert(roundsWithCp1 === 0, 'Checkpoint 1 removed from open rounds after assignment')
    assert(roundsWithCp2 > 0, 'Checkpoint 2 still in open rounds')
    
    // Step 3: Cancel the assignment
    console.log('\n  Step 3: Cancelling assignment...')
    await axios.post(`${API_URL}/assignments/${assignmentId}/cancel`, {
      reason: 'Test cancellation'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    // Wait for open rounds reconciliation
    await new Promise(resolve => setTimeout(resolve, 2000))
    
    // Parse assignment times for checking
    const [sDate2, sTime2] = startsAtLocal.split('T')
    const [eDate2, eTime2] = endsAtLocal.split('T')
    const tomorrowUtc = new Date(`${sDate2}T${sTime2}:00+03:00`)
    const tomorrowEndUtc = new Date(`${eDate2}T${eTime2}:00+03:00`)
    
    // Check that checkpoint 1 is back in open rounds
    const openRoundsAfter = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        startsAt: { [Op.gte]: tomorrowUtc },
        endsAt: { [Op.lte]: tomorrowEndUtc }
      }
    })
    
    const openRoundIdsAfter = openRoundsAfter.map(r => r.id)
    
    const roundsWithCp1After = await RoundCheckpoint.count({
      where: {
        roundId: { [Op.in]: openRoundIdsAfter },
        checkpointId: testCheckpoint1.id
      }
    })
    
    console.log(`  ℹ️  Open rounds with CP1 after cancel: ${roundsWithCp1After}`)
    assert(roundsWithCp1After > 0, 'Checkpoint 1 added back to open rounds after cancellation')
    
    // Step 4: Switch to FREE mode
    console.log('\n  Step 4: Switching to FREE mode...')
    await axios.put(`${API_URL}/settings/patrol`, {
      patrolMode: 'FREE'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    // Wait for cleanup
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    // Check that all future open rounds are deleted
    const openRoundsAfterFree = await PatrolRound.count({
      where: {
        adminId,
        assignmentId: null,
        startsAt: { [Op.gte]: new Date() },
        status: 'pending'
      }
    })
    
    console.log(`  ℹ️  Open rounds after switching to FREE: ${openRoundsAfterFree}`)
    assert(openRoundsAfterFree === 0, 'All future open rounds deleted when switching to FREE mode')
    
    return true
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.response?.data?.error || error.message}`)
    if (error.response?.data) {
      console.log(`  ℹ️  Response data:`, JSON.stringify(error.response.data, null, 2))
    }
    return false
  }
}

// Run test
async function runTest() {
  console.log('🧪 Open Rounds Reconciliation API Test')
  console.log('======================================')
  
  try {
    await setup()
    
    const success = await testOpenRoundsReconciliation()
    
    await cleanup()
    
    console.log('\n======================================')
    if (success) {
      console.log('✅ Test completed successfully')
    } else {
      console.log('❌ Test failed')
    }
    
    process.exit(success ? 0 : 1)
  } catch (error) {
    console.error('\n❌ Test setup/cleanup failed:', error.message)
    console.error(error.stack)
    process.exit(1)
  }
}

runTest()

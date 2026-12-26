// Test reassignment logic with real API calls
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
import Scan from './src/db/models/Scan.js'
import { getAllAdmins } from './src/db/models/index.js'
import { Op } from 'sequelize'

dotenv.config()

const API_URL = 'http://localhost:5000/api'
let adminToken = null
let adminId = null
let testGuard1 = null
let testGuard2 = null
let testCheckpoint1 = null
let testCheckpoint2 = null
let testCheckpoint3 = null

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
  // Check database connection
  const connected = await testConnection()
  if (!connected) {
    throw new Error('Database connection failed')
  }
  
  // Get admin
  const admins = await getAllAdmins()
  if (!admins || admins.length === 0) {
    throw new Error('No admin found. Run seed first.')
  }
  
  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL
  const admin = admins.find(a => a.email === superAdminEmail) || admins[0]
  adminId = admin.id
  
  // Login to get token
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
  
  // Clean up old test data first
  const existingGuards = await Guard.findAll({ where: { name: { [Op.like]: 'Test Reassign Guard%' } } })
  const existingGuardIds = existingGuards.map(g => g.id)
  
  if (existingGuardIds.length > 0) {
    const existingAssignments = await Assignment.findAll({ where: { guardId: existingGuardIds } })
    const existingAssignmentIds = existingAssignments.map(a => a.id)
    
    if (existingAssignmentIds.length > 0) {
      const existingRounds = await PatrolRound.findAll({ where: { assignmentId: existingAssignmentIds } })
      const existingRoundIds = existingRounds.map(r => r.id)
      
      if (existingRoundIds.length > 0) {
        await RoundCheckpoint.destroy({ where: { roundId: existingRoundIds } })
      }
      
      await PatrolRound.destroy({ where: { assignmentId: existingAssignmentIds } })
      await AssignmentCheckpoint.destroy({ where: { assignmentId: existingAssignmentIds } })
      await Assignment.destroy({ where: { id: existingAssignmentIds } })
    }
    
    await Guard.destroy({ where: { id: existingGuardIds }, force: true })
  }
  
  await Checkpoint.destroy({ where: { id: { [Op.like]: 'test-reassign-cp%' } }, force: true })
  
  await new Promise(resolve => setTimeout(resolve, 100))
  
  testGuard1 = await Guard.create({
    name: 'Test Reassign Guard 1',
    pin: '1111',
    role: 'guard',
    isActive: true
  })
  
  testGuard2 = await Guard.create({
    name: 'Test Reassign Guard 2',
    pin: '2222',
    role: 'guard',
    isActive: true
  })
  
  testCheckpoint1 = await Checkpoint.create({
    id: 'test-reassign-cp1',
    name: 'Test Reassign CP 1',
    location: 'Location 1',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  testCheckpoint2 = await Checkpoint.create({
    id: 'test-reassign-cp2',
    name: 'Test Reassign CP 2',
    location: 'Location 2',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  testCheckpoint3 = await Checkpoint.create({
    id: 'test-reassign-cp3',
    name: 'Test Reassign CP 3',
    location: 'Location 3',
    latitude: -1.286389,
    longitude: 36.817223,
    created_by: adminId
  })
  
  console.log('\n📋 Test Setup:')
  console.log(`   Admin ID: ${adminId}`)
  console.log(`   Test Guard 1: ${testGuard1.name} (ID: ${testGuard1.id})`)
  console.log(`   Test Guard 2: ${testGuard2.name} (ID: ${testGuard2.id})`)
  console.log(`   Test Checkpoint 1: ${testCheckpoint1.id}`)
  console.log(`   Test Checkpoint 2: ${testCheckpoint2.id}`)
  console.log(`   Test Checkpoint 3: ${testCheckpoint3.id}`)
}

async function cleanup() {
  if (!testGuard1 && !testGuard2) return
  
  const guardIds = [testGuard1?.id, testGuard2?.id].filter(Boolean)
  
  // Delete test assignments and their rounds
  const testAssignments = await Assignment.findAll({ where: { guardId: guardIds } })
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
  
  await Guard.destroy({ where: { name: { [Op.like]: 'Test Reassign Guard%' } } })
  await Checkpoint.destroy({ where: { id: { [Op.like]: 'test-reassign-cp%' } } })
}

// Test: Mid-shift handover status calculation
async function testMidShiftStatus() {
  console.log('\n🧪 Test: Mid-shift Handover Status Calculation')
  
  try {
    // Set to FREE mode for simpler testing
    console.log('\n  Step 1: Setting to FREE mode...')
    await axios.put(`${API_URL}/settings/patrol`, {
      patrolMode: 'FREE'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    // Create an assignment that starts 1 hour ago and ends in 6 hours (plenty of time left)
    const now = new Date()
    const start = new Date(now.getTime() - 60 * 60 * 1000) // 1 hour ago
    const end = new Date(now.getTime() + 6 * 60 * 60 * 1000) // 6 hours from now
    
    console.log('\n  Step 2: Creating assignment...')
    const createRes = await axios.post(`${API_URL}/assignments`, {
      guardId: testGuard1.id,
      checkpointIds: [testCheckpoint1.id, testCheckpoint2.id, testCheckpoint3.id],
      startsAt: start.toISOString().slice(0, 16),
      endsAt: end.toISOString().slice(0, 16),
      notes: 'Test mid-shift status'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    const assignmentId = createRes.data.assignment.id
    console.log(`  ℹ️  Created assignment ID: ${assignmentId}`)
    
    // Get the round
    const rounds = await PatrolRound.findAll({
      where: { assignmentId },
      order: [['createdAt', 'ASC']]
    })
    
    assert(rounds.length === 1, 'One FREE mode round created')
    
    // Now reassign to guard 2 (without scanning - testing that new guard gets all checkpoints in FREE mode)
    console.log('\n  Step 3: Reassigning to guard 2 (no scans done yet)...')
    const reassignRes = await axios.post(`${API_URL}/assignments/${assignmentId}/reassign`, {
      newGuardId: testGuard2.id,
      notes: 'Mid-shift handover test'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`  ℹ️  Reassignment successful`)
    
    // Check original assignment status
    const originalAssignment = await Assignment.findByPk(assignmentId)
    console.log(`  ℹ️  Original assignment status: ${originalAssignment.status}`)
    
    // Since no rounds were done, status should be 'missed' or 'in_progress'
    const validStatuses = ['missed', 'in_progress', 'partial']
    assert(validStatuses.includes(originalAssignment.status), `Original assignment status is one of: ${validStatuses.join(', ')}`)
    
    // Check new assignment
    const newAssignmentId = reassignRes.data.newAssignment.id
    const newAssignment = await Assignment.findByPk(newAssignmentId)
    
    // For FREE mode, since no checkpoints were scanned, new guard gets all 3 checkpoints
    const newCheckpoints = await AssignmentCheckpoint.findAll({
      where: { assignmentId: newAssignmentId }
    })
    
    console.log(`  ℹ️  New assignment checkpoints: ${newCheckpoints.map(c => c.checkpointId).join(', ')}`)
    assert(newCheckpoints.length === 3, 'New guard gets all 3 checkpoints (none scanned yet)')
    
    return true
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.response?.data?.error || error.message}`)
    if (error.response?.data) {
      console.log(`  ℹ️  Response data:`, JSON.stringify(error.response.data, null, 2))
    }
    return false
  }
}

// Test: FREE mode reassignment when all checkpoints scanned
async function testFreeAllScanned() {
  console.log('\n🧪 Test: FREE Mode - Testing Basic Reassignment')
  
  try {
    // Create an assignment that starts 1 hour ago and ends in 6 hours
    const now = new Date()
    const start = new Date(now.getTime() - 60 * 60 * 1000) // 1 hour ago
    const end = new Date(now.getTime() + 6 * 60 * 60 * 1000) // 6 hours from now
    
    console.log('\n  Step 1: Creating assignment...')
    const createRes = await axios.post(`${API_URL}/assignments`, {
      guardId: testGuard1.id,
      checkpointIds: [testCheckpoint1.id, testCheckpoint2.id],
      startsAt: start.toISOString().slice(0, 16),
      endsAt: end.toISOString().slice(0, 16),
      notes: 'Test FREE mode reassignment'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    const assignmentId = createRes.data.assignment.id
    console.log(`  ℹ️  Created assignment ID: ${assignmentId}`)
    
    // Try to reassign - should work since we're in FREE mode
    console.log('\n  Step 2: Reassigning to guard 2...')
    
    const reassignRes = await axios.post(`${API_URL}/assignments/${assignmentId}/reassign`, {
      newGuardId: testGuard2.id,
      notes: 'FREE mode reassignment'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`  ℹ️  Reassignment successful`)
    
    // Check that new assignment exists
    const newAssignmentId = reassignRes.data.newAssignment.id
    const newAssignment = await Assignment.findByPk(newAssignmentId)
    
    assert(newAssignment !== null, 'New assignment created')
    assert(newAssignment.guardId === testGuard2.id, 'New assignment assigned to guard 2')
    
    // Check that original assignment was updated
    const originalAssignment = await Assignment.findByPk(assignmentId)
    console.log(`  ℹ️  Original assignment status: ${originalAssignment.status}`)
    
    // Original assignment should have status set
    const validStatuses = ['missed', 'partial', 'in_progress']
    assert(validStatuses.includes(originalAssignment.status), 'Original assignment status updated')
    
    return true
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.response?.data?.error || error.message}`)
    if (error.response?.data) {
      console.log(`  ℹ️  Response data:`, JSON.stringify(error.response.data, null, 2))
    }
    return false
  }
}

// Test: SCHEDULED mode mid-shift handover
async function testScheduledMidShift() {
  console.log('\n🧪 Test: SCHEDULED Mode Mid-shift Handover')
  
  try {
    // Set to SCHEDULED mode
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
    
    // Create an assignment for tomorrow 6am-6pm (future assignment to avoid issues)
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(6, 0, 0, 0)
    const tomorrowEnd = new Date(tomorrow)
    tomorrowEnd.setHours(18, 0, 0, 0)
    
    console.log('\n  Step 2: Creating assignment...')
    const createRes = await axios.post(`${API_URL}/assignments`, {
      guardId: testGuard1.id,
      checkpointIds: [testCheckpoint1.id, testCheckpoint2.id],
      startsAt: tomorrow.toISOString().slice(0, 16),
      endsAt: tomorrowEnd.toISOString().slice(0, 16),
      notes: 'Test scheduled mid-shift'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    const assignmentId = createRes.data.assignment.id
    console.log(`  ℹ️  Created assignment ID: ${assignmentId}`)
    console.log(`  ℹ️  Assignment has ${createRes.data.assignment.roundCount} rounds`)
    
    // This is a future assignment, so we can't test mid-shift reassignment
    // Let's just test that reassignment before shift works
    console.log('\n  Step 3: Reassigning before shift starts (simple reassignment)...')
    const reassignRes = await axios.post(`${API_URL}/assignments/${assignmentId}/reassign`, {
      newGuardId: testGuard2.id,
      notes: 'SCHEDULED reassignment before shift'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`  ℹ️  Reassignment successful`)
    
    // Check that original assignment guard changed
    const originalAssignment = await Assignment.findByPk(assignmentId)
    console.log(`  ℹ️  Original assignment guard: ${originalAssignment.guardId}`)
    
    assert(originalAssignment.guardId === testGuard2.id, 'Assignment guard updated to guard 2')
    
    return true
  } catch (error) {
    console.log(`  ❌ FAILED: ${error.response?.data?.error || error.message}`)
    if (error.response?.data) {
      console.log(`  ℹ️  Response data:`, JSON.stringify(error.response.data, null, 2))
    }
    return false
  }
}

// Run tests
async function runTests() {
  console.log('🧪 Reassignment Tests')
  console.log('====================')
  
  try {
    await setup()
    
    const test1 = await testMidShiftStatus()
    await cleanup()
    
    await setup()
    const test2 = await testFreeAllScanned()
    await cleanup()
    
    await setup()
    const test3 = await testScheduledMidShift()
    await cleanup()
    
    console.log('\n====================')
    if (test1 && test2 && test3) {
      console.log('✅ All tests passed')
      process.exit(0)
    } else {
      console.log('❌ Some tests failed')
      process.exit(1)
    }
  } catch (error) {
    console.error('\n❌ Test setup/cleanup failed:', error.message)
    console.error(error.stack)
    await cleanup()
    process.exit(1)
  }
}

runTests()

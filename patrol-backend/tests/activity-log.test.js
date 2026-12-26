/**
 * Activity Log Test Suite
 * 
 * Tests that all mutation operations write activity log entries
 * with proper branch admin ID, actor info, and sanitized details.
 */

import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import ActivityLog from '../src/db/models/ActivityLog.js'

const API_URL = 'http://localhost:5000/api'

// Test users
let adminToken, adminId
let testCheckpointId, testAssignmentId

describe('Activity Log System', () => {
  
  before(async () => {
    console.log('\n🔑 Setting up test user...')
    
    // Login as admin
    const adminLogin = await axios.post(`${API_URL}/auth/admin/login`, {
      email: 'kenyaniemmanuel44@gmail.com',
      password: 'manu@2026'
    })
    adminToken = adminLogin.data.token
    adminId = adminLogin.data.user.id
    console.log(`✓ Admin logged in (ID: ${adminId})`)
  })
  
  after(async () => {
    console.log('\n✓ Activity log tests complete')
  })
  
  it('should log checkpoint creation', async () => {
    // Create checkpoint
    const createRes = await axios.post(`${API_URL}/checkpoints`, {
      name: 'Test Activity Log CP',
      location: 'Test Location',
      description: 'Created to test activity logging',
      latitude: -1.2921,
      longitude: 36.8219,
      accuracy: 10,
      allowed_radius: 50
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    testCheckpointId = createRes.data.id
    console.log(`\n✓ Created checkpoint ${testCheckpointId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'checkpoint.create',
        targetId: testCheckpointId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for checkpoint creation')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.actorRole, 'admin', 'Should have correct actor role')
    assert.equal(log.targetType, 'checkpoint', 'Should have correct target type')
    assert.equal(log.details.name, 'Test Activity Log CP', 'Should have checkpoint name')
    
    console.log('✓ Activity log entry verified for checkpoint creation')
  })
  
  it('should log checkpoint update', async () => {
    // Update checkpoint
    await axios.put(`${API_URL}/checkpoints/${testCheckpointId}`, {
      name: 'Updated Activity Log CP',
      location: 'Updated Location'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`\n✓ Updated checkpoint ${testCheckpointId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'checkpoint.update',
        targetId: testCheckpointId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for checkpoint update')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.details.name, 'Updated Activity Log CP', 'Should have updated name')
    
    console.log('✓ Activity log entry verified for checkpoint update')
  })
  
  it('should log guard creation (no PIN in details)', async () => {
    // Get a supervisor to assign to
    const adminsRes = await axios.get(`${API_URL}/admins`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    const supervisors = adminsRes.data.filter(a => a.role === 'supervisor')
    
    if (supervisors.length === 0) {
      console.log('\n⚠ Skipping guard creation test - no supervisors available')
      return
    }
    
    const supervisorId = supervisors[0].id
    
    // Create guard
    const createRes = await axios.post(`${API_URL}/guards`, {
      name: 'Test Activity Guard',
      pin: '9876',
      supervisorId: supervisorId
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    const newGuardId = createRes.data.id
    console.log(`\n✓ Created guard ${newGuardId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'guard.create',
        targetId: newGuardId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for guard creation')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.details.name, 'Test Activity Guard', 'Should have guard name')
    assert.equal(log.details.supervisorId, supervisorId, 'Should have supervisor ID')
    
    // Ensure PIN is NOT in details
    const detailsStr = JSON.stringify(log.details).toLowerCase()
    assert.ok(!detailsStr.includes('pin'), 'Details should NOT contain PIN')
    assert.ok(!detailsStr.includes('9876'), 'Details should NOT contain PIN value')
    
    console.log('✓ Activity log entry verified for guard creation (PIN excluded)')
    
    // Clean up
    await axios.delete(`${API_URL}/guards/${newGuardId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
  })
  
  it('should log assignment creation', async () => {
    // Get a guard
    const guardsRes = await axios.get(`${API_URL}/guards`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    const guard = guardsRes.data.find(g => g.role === 'guard')
    
    if (!guard) {
      console.log('⚠ Skipping assignment test - no guards available')
      return
    }
    
    // Create assignment
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(8, 0, 0, 0)
    
    const dayAfter = new Date(tomorrow)
    dayAfter.setHours(16, 0, 0, 0)
    
    const createRes = await axios.post(`${API_URL}/assignments`, {
      guardId: guard.id,
      checkpointIds: [testCheckpointId],
      startsAt: tomorrow.toISOString().slice(0, 16),
      endsAt: dayAfter.toISOString().slice(0, 16),
      notes: 'Activity log test assignment'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    testAssignmentId = createRes.data.assignment.id
    console.log(`\n✓ Created assignment ${testAssignmentId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'assignment.create',
        targetId: testAssignmentId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for assignment creation')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.targetType, 'assignment', 'Should have correct target type')
    assert.equal(log.details.guardId, guard.id, 'Should have guard ID')
    assert.ok(log.details.roundCount > 0, 'Should have round count')
    
    console.log('✓ Activity log entry verified for assignment creation')
  })
  
  it('should log assignment cancellation with reason', async () => {
    if (!testAssignmentId) {
      console.log('⚠ Skipping cancel test - no test assignment')
      return
    }
    
    // Cancel assignment
    await axios.post(`${API_URL}/assignments/${testAssignmentId}/cancel`, {
      reason: 'Testing activity log'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`\n✓ Cancelled assignment ${testAssignmentId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'assignment.cancel',
        targetId: testAssignmentId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for assignment cancellation')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.reason, 'Testing activity log', 'Should have cancellation reason')
    
    console.log('✓ Activity log entry verified for assignment cancellation')
  })
  
  it('should log settings update', async () => {
    // Update patrol settings
    await axios.put(`${API_URL}/settings/patrol`, {
      patrolMode: 'FREE'
    }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log('\n✓ Updated patrol settings')
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'settings.update',
        adminId: adminId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for settings update')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.targetType, 'settings', 'Should have correct target type')
    assert.equal(log.details.patrolMode, 'FREE', 'Should have patrol mode')
    
    console.log('✓ Activity log entry verified for settings update')
  })
  
  it('should log checkpoint deletion', async () => {
    // Delete checkpoint
    await axios.delete(`${API_URL}/checkpoints/${testCheckpointId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    
    console.log(`\n✓ Deleted checkpoint ${testCheckpointId}`)
    
    // Check activity log
    const logs = await ActivityLog.findAll({
      where: {
        action: 'checkpoint.delete',
        targetId: testCheckpointId
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })
    
    assert.equal(logs.length, 1, 'Should have 1 log entry for checkpoint deletion')
    const log = logs[0]
    
    assert.equal(log.adminId, adminId, 'Should have correct admin ID')
    assert.equal(log.actorId, adminId, 'Should have correct actor ID')
    assert.equal(log.targetType, 'checkpoint', 'Should have correct target type')
    
    console.log('✓ Activity log entry verified for checkpoint deletion')
  })
})

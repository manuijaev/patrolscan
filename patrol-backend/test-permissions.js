/**
 * Step 4 Permissions Test
 * Tests:
 *   1. Settings endpoints return 403 for supervisors
 *   2. Settings endpoint (patrol-context) returns 200 for supervisors (read-only)
 *   3. Supervisor cannot delete a checkpoint
 *   4. Supervisor cannot delete an incident
 *   5. Admin can delete a checkpoint
 *   6. Admin can delete an incident
 *   7. Supervisor gets correct patrol-context (branch mode + schedule)
 *
 * Uses real API and real database.
 */

import axios from 'axios'
import pkg from 'pg'
import bcrypt from 'bcrypt'

const { Client } = pkg
const BASE = 'http://localhost:5000/api'
const PASS = '✅'
const FAIL = '❌'

let failures = 0
function assert(label, cond) {
  if (cond) { console.log(`  ${PASS} ${label}`) }
  else       { console.log(`  ${FAIL} ${label}`); failures++ }
}

async function dbClient() {
  const c = new Client({ host:'localhost', port:5432, database:'patrol_dashboard', user:'admin', password:'admin123' })
  await c.connect()
  return c
}

async function login(email, password) {
  const r = await axios.post(`${BASE}/auth/admin/login`, { email, password })
  return r.data.token
}

function api(token) {
  return axios.create({ baseURL: BASE, headers: { Authorization: `Bearer ${token}` } })
}

async function status(promise) {
  try { await promise; return 200 }
  catch (e) { return e.response?.status || 0 }
}

// ─── State ────────────────────────────────────────────────────────────────────

let tAdmin, tSupervisor
let aAdmin, aSupervisor
let tempSupId = null
let testCpId = null
let testIncidentId = null
let dbConn = null

// ─── Setup ────────────────────────────────────────────────────────────────────

async function setup() {
  console.log('\n=== SETUP ===')
  dbConn = await dbClient()

  // Admin login
  tAdmin = await login('kenyaniemmanuel44@gmail.com', 'Change-This-SecurePassword-123!')
  aAdmin = api(tAdmin)
  console.log('  Admin (super-admin) logged in')

  // Create a temporary supervisor under admin 1 (manager_id = 1)
  const hash = await bcrypt.hash('sup4test123', 10)
  const r = await dbConn.query(
    `INSERT INTO admins (email, password, role, "isActive", manager_id, "inviteAccepted")
     VALUES ('sup4test@test.com', $1, 'supervisor', true, 1, true) RETURNING id`,
    [hash]
  )
  tempSupId = r.rows[0].id
  console.log(`  Created temp supervisor id=${tempSupId}`)

  tSupervisor = await login('sup4test@test.com', 'sup4test123')
  aSupervisor = api(tSupervisor)
  console.log('  Supervisor logged in')

  // Set admin 1 to SCHEDULED so patrol-context test has something to verify
  await aAdmin.put('/settings/patrol', {
    patrolMode: 'SCHEDULED',
    scheduleConfig: { startTime: '07:00', endTime: '19:00', frequencyMinutes: 60, graceMinutes: 10 }
  })
  console.log('  Admin mode set to SCHEDULED for patrol-context test')

  // Create a test checkpoint under admin 1's branch
  const cpR = await aAdmin.post('/checkpoints', {
    name: 'Perm-Test-CP',
    latitude: -1.2921, longitude: 36.8219, accuracy: 10, allowed_radius: 50
  })
  testCpId = cpR.data.id
  console.log(`  Created test checkpoint id=${testCpId}`)
}

// ─── Tests ────────────────────────────────────────────────────────────────────

async function testSettingsBlocked() {
  console.log('\n=== TEST 1: Settings endpoints blocked for supervisors ===')

  const endpoints = [
    { method: 'get',  path: '/settings/patrol-mode' },
    { method: 'get',  path: '/settings/schedule-config' },
    { method: 'put',  path: '/settings/patrol',         body: { patrolMode: 'FREE' } },
    { method: 'put',  path: '/settings/patrol-mode',    body: { patrolMode: 'FREE' } },
    { method: 'post', path: '/settings/schedule-preview', body: { startTime:'08:00', endTime:'17:00', frequencyMinutes:60 } },
  ]

  for (const ep of endpoints) {
    const s = await status(aSupervisor[ep.method](ep.path, ep.body))
    assert(`${ep.method.toUpperCase()} ${ep.path} → 403 for supervisor`, s === 403)
  }
}

async function testPatrolContext() {
  console.log('\n=== TEST 2: GET /patrol-context available to supervisors ===')

  const r = await aSupervisor.get('/settings/patrol-context')
  assert('Supervisor gets 200 from /patrol-context', r.status === 200)
  assert('patrolMode is returned', typeof r.data.patrolMode === 'string')
  assert('patrolMode matches branch admin (SCHEDULED)', r.data.patrolMode === 'SCHEDULED')
  assert('scheduleConfig is returned for SCHEDULED mode', r.data.scheduleConfig !== null)
  assert('scheduleConfig.startTime is correct', r.data.scheduleConfig?.startTime === '07:00')
  console.log(`  patrolMode: ${r.data.patrolMode}`)
  console.log(`  scheduleConfig: ${JSON.stringify(r.data.scheduleConfig)}`)

  // Admin also gets patrol-context
  const r2 = await aAdmin.get('/settings/patrol-context')
  assert('Admin gets 200 from /patrol-context', r2.status === 200)
}

async function testCheckpointDeleteBlocked() {
  console.log('\n=== TEST 3: Supervisor cannot delete checkpoint ===')

  const s = await status(aSupervisor.delete(`/checkpoints/${testCpId}`))
  assert(`DELETE /checkpoints/${testCpId} → 403 for supervisor`, s === 403)

  // Verify checkpoint still exists
  const checkR = await aAdmin.get(`/checkpoints/${testCpId}`)
  assert('Checkpoint still exists after blocked delete', checkR.status === 200)
}

async function testIncidentDeleteBlocked() {
  console.log('\n=== TEST 4: Supervisor cannot delete incident ===')

  // Create an incident via DB (guards can create but need guard token; use DB directly)
  const incR = await dbConn.query(
    `INSERT INTO incidents ("guardId", "checkpointId", comment, images, "createdAt", admin_id)
     VALUES (1, $1, 'Test incident for perm test', '[]', NOW(), 1) RETURNING id`,
    [testCpId]
  )
  testIncidentId = incR.rows[0].id
  console.log(`  Created test incident id=${testIncidentId}`)

  const s = await status(aSupervisor.delete(`/incidents/${testIncidentId}`))
  assert(`DELETE /incidents/${testIncidentId} → 403 for supervisor`, s === 403)

  // Verify incident still exists
  const incidents = (await aAdmin.get('/incidents')).data
  const stillExists = incidents.some(i => i.id === testIncidentId)
  assert('Incident still exists after blocked delete', stillExists)
}

async function testAdminCanDelete() {
  console.log('\n=== TEST 5: Admin can delete checkpoint and incident ===')

  // Admin deletes incident
  const s1 = await status(aAdmin.delete(`/incidents/${testIncidentId}`))
  assert(`Admin can DELETE incident → 200`, s1 === 200)
  testIncidentId = null

  // Admin deletes checkpoint
  const s2 = await status(aAdmin.delete(`/checkpoints/${testCpId}`))
  assert(`Admin can DELETE checkpoint → 200`, s2 === 200)
  testCpId = null
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────

async function cleanup() {
  console.log('\n=== CLEANUP ===')

  if (testIncidentId) {
    await dbConn.query('DELETE FROM incidents WHERE id = $1', [testIncidentId]).catch(() => {})
    console.log(`  Deleted test incident ${testIncidentId}`)
  }
  if (testCpId) {
    await aAdmin.delete(`/checkpoints/${testCpId}`).catch(() => {})
    console.log(`  Deleted test checkpoint ${testCpId}`)
  }
  if (tempSupId) {
    await dbConn.query('DELETE FROM admins WHERE id = $1', [tempSupId]).catch(() => {})
    console.log(`  Deleted temp supervisor ${tempSupId}`)
  }
  if (dbConn) await dbConn.end()

  // Reset admin mode back to FREE
  try {
    await aAdmin.put('/settings/patrol', { patrolMode: 'FREE' })
    console.log('  Reset admin mode to FREE')
  } catch {}
}

// ─── Runner ───────────────────────────────────────────────────────────────────

async function run() {
  try {
    await setup()
    await testSettingsBlocked()
    await testPatrolContext()
    await testCheckpointDeleteBlocked()
    await testIncidentDeleteBlocked()
    await testAdminCanDelete()
    await cleanup()

    console.log('\n' + '='.repeat(50))
    if (failures === 0) {
      console.log('✅  ALL ASSERTIONS PASSED')
    } else {
      console.log(`❌  ${failures} ASSERTION(S) FAILED`)
    }
    console.log('='.repeat(50))
    process.exit(failures > 0 ? 1 : 0)
  } catch (err) {
    console.error('\n❌  UNHANDLED ERROR:', err.message)
    if (err.response) console.error('  Response:', JSON.stringify(err.response.data))
    await cleanup().catch(() => {})
    process.exit(1)
  }
}

run()

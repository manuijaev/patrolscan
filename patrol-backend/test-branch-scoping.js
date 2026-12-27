// Test: Branch Scoping with Two Admins
// Tests that each admin can only access their own branch's data

import axios from 'axios'

const API_URL = 'http://localhost:5000/api'

// Test credentials (need to create these)
const ADMIN1 = {
  email: 'kenyaniemmanuel44@gmail.com',
  password: 'Change-This-SecurePassword-123!',
  id: 1,
  name: 'Emmanuel (Super Admin - Branch 1)'
}

const ADMIN2 = {
  email: 'hiltoppinyi@gmail.com',
  password: null, // Will be set during test
  id: 7,
  name: 'Admin 2 (Branch 2)'
}

let admin1Token = null
let admin2Token = null

async function loginAdmin(email, password) {
  const response = await axios.post(`${API_URL}/auth/admin/login`, { email, password })
  return response.data.token
}

async function setup() {
  console.log('=== SETUP: Preparing Test Environment ===\n')
  
  // Login admin 1
  console.log('1. Logging in Admin 1 (Super Admin)...')
  admin1Token = await loginAdmin(ADMIN1.email, ADMIN1.password)
  console.log('✅ Admin 1 logged in\n')
  
  // Check if admin 2 has password, if not, need to set it up
  console.log('2. Checking Admin 2 status...')
  try {
    // Try to login - if it fails, admin2 needs password setup
    admin2Token = await loginAdmin(ADMIN2.email, 'testpassword123')
    console.log('✅ Admin 2 logged in\n')
  } catch (error) {
    console.log('⚠️  Admin 2 needs password setup')
    console.log('   Please set password for admin 2 first.')
    console.log('   Email: hiltoppinyi@gmail.com')
    throw new Error('Admin 2 not set up')
  }
}

async function testCheckpointIsolation() {
  console.log('=== TEST 1: Checkpoint Isolation ===\n')
  
  // Admin 1 creates checkpoint
  console.log('1. Admin 1 creates checkpoint...')
  const cp1Response = await axios.post(`${API_URL}/checkpoints`, {
    name: 'Admin 1 Checkpoint',
    location: 'Branch 1 Location',
    latitude: -1.2921,
    longitude: 36.8219,
    accuracy: 10,
    allowed_radius: 50
  }, {
    headers: { Authorization: `Bearer ${admin1Token}` }
  })
  const cp1Id = cp1Response.data.id
  console.log(`✅ Created checkpoint: ${cp1Id}`)
  console.log(`   admin_id: ${cp1Response.data.admin_id}\n`)
  
  // Admin 2 creates checkpoint
  console.log('2. Admin 2 creates checkpoint...')
  const cp2Response = await axios.post(`${API_URL}/checkpoints`, {
    name: 'Admin 2 Checkpoint',
    location: 'Branch 2 Location',
    latitude: -1.2921,
    longitude: 36.8219,
    accuracy: 10,
    allowed_radius: 50
  }, {
    headers: { Authorization: `Bearer ${admin2Token}` }
  })
  const cp2Id = cp2Response.data.id
  console.log(`✅ Created checkpoint: ${cp2Id}`)
  console.log(`   admin_id: ${cp2Response.data.admin_id}\n`)
  
  // Admin 1 lists checkpoints (should only see their own)
  console.log('3. Admin 1 lists checkpoints...')
  const admin1Checkpoints = await axios.get(`${API_URL}/checkpoints`, {
    headers: { Authorization: `Bearer ${admin1Token}` }
  })
  console.log(`   Found ${admin1Checkpoints.data.length} checkpoint(s)`)
  const admin1HasCp1 = admin1Checkpoints.data.some(cp => cp.id === cp1Id)
  const admin1HasCp2 = admin1Checkpoints.data.some(cp => cp.id === cp2Id)
  console.log(`   Contains Admin 1's checkpoint: ${admin1HasCp1 ? '✅' : '❌'}`)
  console.log(`   Contains Admin 2's checkpoint: ${admin1HasCp2 ? '❌ (should not)' : '✅'}\n`)
  
  // Admin 2 lists checkpoints (should only see their own)
  console.log('4. Admin 2 lists checkpoints...')
  const admin2Checkpoints = await axios.get(`${API_URL}/checkpoints`, {
    headers: { Authorization: `Bearer ${admin2Token}` }
  })
  console.log(`   Found ${admin2Checkpoints.data.length} checkpoint(s)`)
  const admin2HasCp1 = admin2Checkpoints.data.some(cp => cp.id === cp1Id)
  const admin2HasCp2 = admin2Checkpoints.data.some(cp => cp.id === cp2Id)
  console.log(`   Contains Admin 1's checkpoint: ${admin2HasCp1 ? '❌ (should not)' : '✅'}`)
  console.log(`   Contains Admin 2's checkpoint: ${admin2HasCp2 ? '✅' : '❌'}\n`)
  
  if (admin1HasCp1 && !admin1HasCp2 && !admin2HasCp1 && admin2HasCp2) {
    console.log('✅ TEST 1 PASSED: Checkpoint isolation working\n')
    return { cp1Id, cp2Id }
  } else {
    console.log('❌ TEST 1 FAILED: Checkpoint isolation broken\n')
    throw new Error('Checkpoint isolation failed')
  }
}

async function testSettingsIsolation() {
  console.log('=== TEST 2: Settings Isolation ===\n')
  
  // Admin 1 sets mode to FREE
  console.log('1. Admin 1 sets patrol mode to FREE...')
  await axios.put(`${API_URL}/settings/patrol`, {
    patrolMode: 'FREE'
  }, {
    headers: { Authorization: `Bearer ${admin1Token}` }
  })
  console.log('✅ Admin 1 mode set to FREE\n')
  
  // Admin 2 sets mode to SCHEDULED
  console.log('2. Admin 2 sets patrol mode to SCHEDULED with schedule...')
  await axios.put(`${API_URL}/settings/patrol`, {
    patrolMode: 'SCHEDULED',
    scheduleConfig: {
      startTime: '08:00',
      endTime: '17:00',
      frequencyMinutes: 60,
      graceMinutes: 10
    }
  }, {
    headers: { Authorization: `Bearer ${admin2Token}` }
  })
  console.log('✅ Admin 2 mode set to SCHEDULED\n')
  
  // Verify Admin 1's mode is still FREE
  console.log('3. Verifying Admin 1 mode is still FREE...')
  const admin1Mode = await axios.get(`${API_URL}/settings/patrol-mode`, {
    headers: { Authorization: `Bearer ${admin1Token}` }
  })
  console.log(`   Admin 1 mode: ${admin1Mode.data.patrolMode}`)
  const admin1Correct = admin1Mode.data.patrolMode === 'FREE'
  console.log(`   ${admin1Correct ? '✅' : '❌'} Admin 1 mode unchanged\n`)
  
  // Verify Admin 2's mode is SCHEDULED
  console.log('4. Verifying Admin 2 mode is SCHEDULED...')
  const admin2Mode = await axios.get(`${API_URL}/settings/patrol-mode`, {
    headers: { Authorization: `Bearer ${admin2Token}` }
  })
  console.log(`   Admin 2 mode: ${admin2Mode.data.patrolMode}`)
  const admin2Correct = admin2Mode.data.patrolMode === 'SCHEDULED'
  console.log(`   ${admin2Correct ? '✅' : '❌'} Admin 2 mode correct\n`)
  
  if (admin1Correct && admin2Correct) {
    console.log('✅ TEST 2 PASSED: Settings isolation working\n')
  } else {
    console.log('❌ TEST 2 FAILED: Settings isolation broken\n')
    throw new Error('Settings isolation failed')
  }
}

async function cleanup(cp1Id, cp2Id) {
  console.log('=== CLEANUP ===\n')
  
  if (cp1Id) {
    console.log(`Deleting Admin 1's checkpoint: ${cp1Id}...`)
    await axios.delete(`${API_URL}/checkpoints/${cp1Id}`, {
      headers: { Authorization: `Bearer ${admin1Token}` }
    })
    console.log('✅ Deleted\n')
  }
  
  if (cp2Id) {
    console.log(`Deleting Admin 2's checkpoint: ${cp2Id}...`)
    await axios.delete(`${API_URL}/checkpoints/${cp2Id}`, {
      headers: { Authorization: `Bearer ${admin2Token}` }
    })
    console.log('✅ Deleted\n')
  }
}

async function run() {
  try {
    await setup()
    const { cp1Id, cp2Id } = await testCheckpointIsolation()
    await testSettingsIsolation()
    await cleanup(cp1Id, cp2Id)
    
    console.log('=== ALL TESTS PASSED ===')
    console.log('Branch scoping is working correctly!')
    process.exit(0)
  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.message)
    if (error.response) {
      console.error('Response:', error.response.data)
    }
    process.exit(1)
  }
}

run()

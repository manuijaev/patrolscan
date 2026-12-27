/**
 * Test Script: Assignment Data Accuracy
 * 
 * Reproduces John Weru's scenario and other edge cases to verify:
 * - Scan matching uses latest startsAt, not earliest endsAt
 * - Statuses computed from facts at read time (no cron required)
 * - Slot status correct: upcoming, in_progress, completed, completed_late, missed
 * - Shift stays Active until last grace window closes
 * 
 * TEST 1: John Weru scenario (13:31-14:31 shift, 15-min slots, 10-min grace)
 *   Slots: 13:31-13:46, 13:46-14:01, 14:01-14:16, 14:16-14:31
 *   Scans: 13:50 (Gate A), 14:02 (Gate B), 14:22 (Gate F)
 *   Expected: 3 done, 1 missed
 * 
 * TEST 2: Grace period scan
 * TEST 3: Repeat scan (same checkpoint in same slot)
 * TEST 4: FREE mode shift
 * TEST 5: Status read after shift ends (no cron)
 */

const axios = require('axios');

const API_URL = process.env.API_URL || 'http://localhost:5000/api';
let authToken = '';
let testGuardId = '';
let testAssignmentId = '';
let testCheckpointIds = [];

// Utility functions
function log(msg) {
  console.log(`\n[${new Date().toISOString()}] ${msg}`);
}

function formatTime(isoString) {
  return new Date(isoString).toLocaleTimeString('en-US', { 
    timeZone: 'Africa/Nairobi',
    hour: '2-digit', 
    minute: '2-digit' 
  });
}

// Setup: create test data
async function setup() {
  log('=== SETUP ===');
  
  // Login as admin
  log('Logging in as admin...');
  const loginRes = await axios.post(`${API_URL}/auth/login`, {
    email: 'admin@test.com',
    password: 'admin123'
  });
  authToken = loginRes.data.token;
  
  // Create test checkpoints (Gate A, B, F)
  log('Creating test checkpoints...');
  const checkpointNames = ['Gate A', 'Gate B', 'Gate F'];
  for (const name of checkpointNames) {
    const res = await axios.post(`${API_URL}/checkpoints`, {
      name,
      location: { latitude: -1.286389, longitude: 36.817223 }, // Nairobi
      allowedRadius: 50
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    testCheckpointIds.push(res.data.id);
  }
  
  // Create test guard
  log('Creating test guard...');
  const guardRes = await axios.post(`${API_URL}/guards`, {
    name: 'John Weru',
    email: `john.weru.${Date.now()}@test.com`,
    phoneNumber: '+254700000001',
    branchId: 'default-branch'
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  testGuardId = guardRes.data.id;
  
  log(`✓ Setup complete. Guard ID: ${testGuardId}`);
}

// TEST 1: John Weru scenario
async function testJohnWeruScenario() {
  log('=== TEST 1: John Weru Scenario ===');
  log('Shift: 13:31-14:31 EAT, 15-minute slots, 10-minute grace');
  log('Expected: 3 done, 1 missed');
  
  // Create assignment (13:31-14:31 today)
  const now = new Date();
  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 31, 0); // 13:31 EAT = 10:31 UTC
  const startsAt = new Date(baseDate);
  const endsAt = new Date(baseDate.getTime() + 60 * 60 * 1000); // +1 hour
  
  log(`Creating assignment: ${formatTime(startsAt)} - ${formatTime(endsAt)}`);
  const assignmentRes = await axios.post(`${API_URL}/assignments`, {
    guardId: testGuardId,
    checkpointIds: testCheckpointIds,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    mode: 'SCHEDULED',
    slotDurationMinutes: 15,
    graceMinutes: 10
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  testAssignmentId = assignmentRes.data.id;
  log(`✓ Assignment created: ${testAssignmentId}`);
  
  // Check for warnings
  if (assignmentRes.data.warnings && assignmentRes.data.warnings.length > 0) {
    log('⚠ Warnings:');
    assignmentRes.data.warnings.forEach(w => log(`  - ${w}`));
  }
  
  // Record scans
  const scans = [
    { time: new Date(baseDate.getTime() + 19 * 60 * 1000), checkpoint: 0, name: 'Gate A' }, // 13:50 (19 min after start)
    { time: new Date(baseDate.getTime() + 31 * 60 * 1000), checkpoint: 1, name: 'Gate B' }, // 14:02 (31 min after start)
    { time: new Date(baseDate.getTime() + 51 * 60 * 1000), checkpoint: 2, name: 'Gate F' }  // 14:22 (51 min after start)
  ];
  
  log('\nRecording scans:');
  for (const scan of scans) {
    log(`\n- Scanning ${scan.name} at ${formatTime(scan.time)}`);
    const scanRes = await axios.post(`${API_URL}/scans/record`, {
      checkpointId: testCheckpointIds[scan.checkpoint],
      checkpointName: scan.name,
      latitude: -1.286389,
      longitude: 36.817223,
      accuracy: 10,
      timestamp: scan.time.toISOString()
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (scanRes.data.countedForSlot) {
      log(`  ✓ Linked to slot ${scanRes.data.countedForSlot.slotNumber}: ${formatTime(scanRes.data.countedForSlot.startsAt)} - ${formatTime(scanRes.data.countedForSlot.endsAt)}`);
    } else if (scanRes.data.notCounted) {
      log(`  ✗ Not counted: ${scanRes.data.notCounted.reason}`);
    }
  }
  
  // Read assignment status
  log('\n--- Assignment Status (after 3 scans) ---');
  const statusRes = await axios.get(`${API_URL}/assignments/${testAssignmentId}`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const { totalSlots, doneSlots, missedSlots, currentSlotNumber } = statusRes.data;
  log(`Total slots: ${totalSlots}`);
  log(`Done slots: ${doneSlots}`);
  log(`Missed slots: ${missedSlots}`);
  log(`Current slot number: ${currentSlotNumber || 'N/A'}`);
  
  // Read rounds detail
  log('\n--- Round-by-Round Status ---');
  const roundsRes = await axios.get(`${API_URL}/assignments/${testAssignmentId}/rounds`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  roundsRes.data.forEach(round => {
    log(`Slot ${round.slotNumber}: ${formatTime(round.startsAt)} - ${formatTime(round.endsAt)} → ${round.status}`);
    if (round.checkpoints) {
      round.checkpoints.forEach(cp => {
        log(`  ${cp.scanned ? '✓' : '✗'} ${cp.name}`);
      });
    }
  });
  
  // Verify expectation
  log('\n--- VERIFICATION ---');
  if (doneSlots === 3 && missedSlots === 1) {
    log('✅ TEST 1 PASSED: 3 done, 1 missed');
  } else {
    log(`❌ TEST 1 FAILED: Expected 3 done, 1 missed. Got ${doneSlots} done, ${missedSlots} missed`);
  }
}

// TEST 2: Grace period scan
async function testGracePeriodScan() {
  log('\n=== TEST 2: Grace Period Scan ===');
  log('Shift: 10:00-11:00, 15-minute slots, 10-minute grace');
  log('Scan during grace window (10:17, within 10:15-10:25 grace)');
  
  const now = new Date();
  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0, 0); // 10:00 EAT = 07:00 UTC
  const startsAt = new Date(baseDate);
  const endsAt = new Date(baseDate.getTime() + 60 * 60 * 1000);
  
  const assignmentRes = await axios.post(`${API_URL}/assignments`, {
    guardId: testGuardId,
    checkpointIds: [testCheckpointIds[0]],
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    mode: 'SCHEDULED',
    slotDurationMinutes: 15,
    graceMinutes: 10
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const assignmentId = assignmentRes.data.id;
  
  // Scan at 10:17 (2 minutes into grace window for 10:00-10:15 slot)
  const graceScanTime = new Date(baseDate.getTime() + 17 * 60 * 1000);
  log(`Scanning at ${formatTime(graceScanTime)} (grace window)`);
  
  const scanRes = await axios.post(`${API_URL}/scans/record`, {
    checkpointId: testCheckpointIds[0],
    checkpointName: 'Gate A',
    latitude: -1.286389,
    longitude: 36.817223,
    accuracy: 10,
    timestamp: graceScanTime.toISOString()
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  // Read round status
  const roundsRes = await axios.get(`${API_URL}/assignments/${assignmentId}/rounds`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const firstRound = roundsRes.data[0];
  log(`First slot status: ${firstRound.status}`);
  
  if (firstRound.status === 'completed_late') {
    log('✅ TEST 2 PASSED: Grace period scan marked as completed_late');
  } else {
    log(`❌ TEST 2 FAILED: Expected completed_late, got ${firstRound.status}`);
  }
}

// TEST 3: Repeat scan
async function testRepeatScan() {
  log('\n=== TEST 3: Repeat Scan ===');
  log('Scan same checkpoint twice in same slot');
  
  const now = new Date();
  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0, 0);
  const startsAt = new Date(baseDate);
  const endsAt = new Date(baseDate.getTime() + 60 * 60 * 1000);
  
  const assignmentRes = await axios.post(`${API_URL}/assignments`, {
    guardId: testGuardId,
    checkpointIds: [testCheckpointIds[0]],
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    mode: 'SCHEDULED',
    slotDurationMinutes: 15,
    graceMinutes: 10
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const assignmentId = assignmentRes.data.id;
  
  // First scan
  const scan1Time = new Date(baseDate.getTime() + 5 * 60 * 1000);
  log(`First scan at ${formatTime(scan1Time)}`);
  await axios.post(`${API_URL}/scans/record`, {
    checkpointId: testCheckpointIds[0],
    checkpointName: 'Gate A',
    latitude: -1.286389,
    longitude: 36.817223,
    accuracy: 10,
    timestamp: scan1Time.toISOString()
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  // Second scan (repeat)
  const scan2Time = new Date(baseDate.getTime() + 7 * 60 * 1000);
  log(`Second scan (repeat) at ${formatTime(scan2Time)}`);
  const scan2Res = await axios.post(`${API_URL}/scans/record`, {
    checkpointId: testCheckpointIds[0],
    checkpointName: 'Gate A',
    latitude: -1.286389,
    longitude: 36.817223,
    accuracy: 10,
    timestamp: scan2Time.toISOString()
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  if (scan2Res.data.notCounted && scan2Res.data.notCounted.reason.includes('already')) {
    log('✅ TEST 3 PASSED: Repeat scan not counted');
  } else {
    log('❌ TEST 3 FAILED: Repeat scan should not be counted');
  }
}

// TEST 4: FREE mode
async function testFreeMode() {
  log('\n=== TEST 4: FREE Mode ===');
  log('No slots, just scansToday count');
  
  const now = new Date();
  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0, 0);
  const startsAt = new Date(baseDate);
  const endsAt = new Date(baseDate.getTime() + 2 * 60 * 60 * 1000);
  
  const assignmentRes = await axios.post(`${API_URL}/assignments`, {
    guardId: testGuardId,
    checkpointIds: testCheckpointIds,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    mode: 'FREE',
    slotDurationMinutes: 0,
    graceMinutes: 0
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const assignmentId = assignmentRes.data.id;
  
  // Record 2 scans
  for (let i = 0; i < 2; i++) {
    const scanTime = new Date(baseDate.getTime() + (10 + i * 10) * 60 * 1000);
    await axios.post(`${API_URL}/scans/record`, {
      checkpointId: testCheckpointIds[i],
      checkpointName: `Checkpoint ${i}`,
      latitude: -1.286389,
      longitude: 36.817223,
      accuracy: 10,
      timestamp: scanTime.toISOString()
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
  }
  
  // Read status
  const statusRes = await axios.get(`${API_URL}/assignments/${assignmentId}`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const { scansToday, totalSlots, doneSlots } = statusRes.data;
  log(`Scans today: ${scansToday}`);
  log(`Total slots: ${totalSlots || 'undefined (correct)'}`);
  log(`Done slots: ${doneSlots || 'undefined (correct)'}`);
  
  if (scansToday === 2 && !totalSlots && !doneSlots) {
    log('✅ TEST 4 PASSED: FREE mode shows scansToday only');
  } else {
    log('❌ TEST 4 FAILED: FREE mode should only return scansToday');
  }
}

// TEST 5: Status after shift ends (no cron)
async function testStatusAfterShiftEnds() {
  log('\n=== TEST 5: Status After Shift Ends (No Cron) ===');
  log('Shift ended, read status immediately without cron');
  
  const now = new Date();
  // Create a shift that ended 30 minutes ago
  const baseDate = new Date(now.getTime() - 90 * 60 * 1000); // 90 min ago
  const startsAt = new Date(baseDate);
  const endsAt = new Date(baseDate.getTime() + 60 * 60 * 1000); // ended 30 min ago
  
  const assignmentRes = await axios.post(`${API_URL}/assignments`, {
    guardId: testGuardId,
    checkpointIds: [testCheckpointIds[0], testCheckpointIds[1]],
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    mode: 'SCHEDULED',
    slotDurationMinutes: 15,
    graceMinutes: 10
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const assignmentId = assignmentRes.data.id;
  
  // Record 1 scan in the first slot
  const scanTime = new Date(baseDate.getTime() + 5 * 60 * 1000);
  await axios.post(`${API_URL}/scans/record`, {
    checkpointId: testCheckpointIds[0],
    checkpointName: 'Gate A',
    latitude: -1.286389,
    longitude: 36.817223,
    accuracy: 10,
    timestamp: scanTime.toISOString()
  }, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  // Read status now (shift has ended)
  const statusRes = await axios.get(`${API_URL}/assignments/${assignmentId}`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  
  const { status, totalSlots, doneSlots, missedSlots } = statusRes.data;
  log(`Assignment status: ${status}`);
  log(`Total slots: ${totalSlots}, Done: ${doneSlots}, Missed: ${missedSlots}`);
  
  if (status === 'Ended' && doneSlots >= 1 && missedSlots >= 1) {
    log('✅ TEST 5 PASSED: Status computed correctly after shift ended');
  } else {
    log(`❌ TEST 5 FAILED: Expected Ended status with correct slot counts`);
  }
}

// Cleanup
async function cleanup() {
  log('\n=== CLEANUP ===');
  log('Deleting test data...');
  
  // Delete test assignment
  if (testAssignmentId) {
    await axios.delete(`${API_URL}/assignments/${testAssignmentId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(() => {});
  }
  
  // Delete test guard
  if (testGuardId) {
    await axios.delete(`${API_URL}/guards/${testGuardId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(() => {});
  }
  
  // Delete test checkpoints
  for (const id of testCheckpointIds) {
    await axios.delete(`${API_URL}/checkpoints/${id}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(() => {});
  }
  
  log('✓ Cleanup complete');
}

// Main
async function main() {
  try {
    await setup();
    await testJohnWeruScenario();
    await testGracePeriodScan();
    await testRepeatScan();
    await testFreeMode();
    await testStatusAfterShiftEnds();
  } catch (err) {
    console.error('\n❌ TEST ERROR:', err.response?.data || err.message);
    console.error(err.stack);
  } finally {
    // Don't auto-cleanup so you can inspect the data
    log('\n=== TESTS COMPLETE ===');
    log('Note: Test data not cleaned up. Inspect manually or run cleanup() if needed.');
  }
}

main();

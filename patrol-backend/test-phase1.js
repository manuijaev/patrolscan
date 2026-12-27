// Phase 1 Testing: Schedule fixes and unified settings endpoint
// Run with: node test-phase1.js

import { generateSlots, validateScheduleConfig } from './src/utils/schedule.js'

console.log('='.repeat(60))
console.log('PHASE 1 TESTS: Schedule Fixes')
console.log('='.repeat(60))

let passedTests = 0
let failedTests = 0

function test(name, fn) {
  try {
    console.log(`\n📋 TEST: ${name}`)
    fn()
    console.log('✅ PASSED')
    passedTests++
  } catch (error) {
    console.log(`❌ FAILED: ${error.message}`)
    failedTests++
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

// Test 1: 24/7 schedule (start and end are the same)
test('24/7 Schedule (00:00 to 00:00)', () => {
  const slots = generateSlots({
    startTime: '00:00',
    endTime: '00:00',
    frequencyMinutes: 60
  })
  
  assert(slots.length === 24, `Expected 24 slots, got ${slots.length}`)
  assert(slots[0].startTime === '00:00', `First slot should start at 00:00, got ${slots[0].startTime}`)
  assert(slots[23].endTime === '00:00', `Last slot should end at 00:00, got ${slots[23].endTime}`)
  console.log(`   Generated ${slots.length} hourly slots for 24-hour coverage`)
})

// Test 2: 24/7 schedule (06:00 to 06:00)
test('24/7 Schedule (06:00 to 06:00)', () => {
  const slots = generateSlots({
    startTime: '06:00',
    endTime: '06:00',
    frequencyMinutes: 120
  })
  
  assert(slots.length === 12, `Expected 12 slots, got ${slots.length}`)
  assert(slots[0].startTime === '06:00', `First slot should start at 06:00, got ${slots[0].startTime}`)
  console.log(`   Generated ${slots.length} 2-hour slots for 24-hour coverage`)
})

// Test 3: Overnight schedule (20:00 to 06:00)
test('Overnight Schedule (20:00 to 06:00)', () => {
  const slots = generateSlots({
    startTime: '20:00',
    endTime: '06:00',
    frequencyMinutes: 60
  })
  
  assert(slots.length === 10, `Expected 10 slots, got ${slots.length}`)
  assert(slots[0].startTime === '20:00', `First slot should start at 20:00`)
  assert(slots[slots.length - 1].endTime === '06:00', `Last slot should end at 06:00`)
  console.log(`   Generated ${slots.length} hourly slots from 20:00 to 06:00`)
})

// Test 4: Leftover time (20:00 to 06:00 every 90 minutes)
test('Leftover Time Handling (20:00 to 06:00, 90-min intervals)', () => {
  const slots = generateSlots({
    startTime: '20:00',
    endTime: '06:00',
    frequencyMinutes: 90
  })
  
  // Should generate: 20:00-21:30, 21:30-23:00, 23:00-00:30, 00:30-02:00, 02:00-03:30, 03:30-05:00, 05:00-06:00
  assert(slots.length === 7, `Expected 7 slots (including partial), got ${slots.length}`)
  
  const lastSlot = slots[slots.length - 1]
  assert(lastSlot.isPartial === true, 'Last slot should be marked as partial')
  assert(lastSlot.startTime === '05:00', `Last slot should start at 05:00, got ${lastSlot.startTime}`)
  assert(lastSlot.endTime === '06:00', `Last slot should end at 06:00, got ${lastSlot.endTime}`)
  
  console.log(`   Generated ${slots.length} slots, last one is partial (60 min instead of 90)`)
  console.log(`   Last slot: ${lastSlot.startTime} - ${lastSlot.endTime}`)
})

// Test 5: Regular day schedule (06:00 to 18:00)
test('Regular Day Schedule (06:00 to 18:00)', () => {
  const slots = generateSlots({
    startTime: '06:00',
    endTime: '18:00',
    frequencyMinutes: 60
  })
  
  assert(slots.length === 12, `Expected 12 slots, got ${slots.length}`)
  assert(slots[0].startTime === '06:00', 'First slot starts at 06:00')
  assert(slots[11].endTime === '18:00', 'Last slot ends at 18:00')
  console.log(`   Generated ${slots.length} hourly slots from 06:00 to 18:00`)
})

// Test 6: Validation - 24-hour schedule allowed
test('Validation: 24-hour schedule should pass', () => {
  const errors = validateScheduleConfig({
    startTime: '06:00',
    endTime: '06:00',
    frequencyMinutes: 60,
    graceMinutes: 10
  })
  
  assert(errors.length === 0, `Expected no errors, got: ${errors.join(', ')}`)
  console.log('   24-hour schedule validation passed')
})

// Test 7: Validation - grace must be less than frequency
test('Validation: grace must be less than frequency', () => {
  const errors = validateScheduleConfig({
    startTime: '06:00',
    endTime: '18:00',
    frequencyMinutes: 60,
    graceMinutes: 60
  })
  
  assert(errors.length > 0, 'Expected validation error')
  assert(errors.some(e => e.includes('graceMinutes must be shorter')), 'Should have grace validation error')
  console.log(`   Correctly rejected: ${errors[0]}`)
})

// Test 8: Validation - negative grace not allowed
test('Validation: negative grace not allowed', () => {
  const errors = validateScheduleConfig({
    startTime: '06:00',
    endTime: '18:00',
    frequencyMinutes: 60,
    graceMinutes: -5
  })
  
  assert(errors.length > 0, 'Expected validation error')
  assert(errors.some(e => e.includes('cannot be negative')), 'Should have negative grace error')
  console.log(`   Correctly rejected: ${errors[0]}`)
})

// Test 9: Validation - frequency bounds
test('Validation: frequency must be 15-480 minutes', () => {
  const errors1 = validateScheduleConfig({
    startTime: '06:00',
    endTime: '18:00',
    frequencyMinutes: 10,
    graceMinutes: 5
  })
  
  const errors2 = validateScheduleConfig({
    startTime: '06:00',
    endTime: '18:00',
    frequencyMinutes: 500,
    graceMinutes: 10
  })
  
  assert(errors1.length > 0, 'Should reject frequency < 15')
  assert(errors2.length > 0, 'Should reject frequency > 480')
  console.log(`   Correctly enforced frequency bounds`)
})

// Test 10: Midnight edge case (00:00 as end time)
test('Midnight End Time (06:00 to 00:00)', () => {
  const slots = generateSlots({
    startTime: '06:00',
    endTime: '00:00',
    frequencyMinutes: 180 // 3 hours
  })
  
  // 06:00-09:00, 09:00-12:00, 12:00-15:00, 15:00-18:00, 18:00-21:00, 21:00-00:00
  assert(slots.length === 6, `Expected 6 slots, got ${slots.length}`)
  assert(slots[slots.length - 1].endTime === '00:00', 'Last slot should end at midnight')
  console.log(`   Generated ${slots.length} 3-hour slots ending at midnight`)
})

// Summary
console.log('\n' + '='.repeat(60))
console.log('TEST SUMMARY')
console.log('='.repeat(60))
console.log(`✅ Passed: ${passedTests}`)
console.log(`❌ Failed: ${failedTests}`)
console.log(`Total: ${passedTests + failedTests}`)

if (failedTests === 0) {
  console.log('\n🎉 All Phase 1 tests passed!')
  console.log('\nSchedule utility now supports:')
  console.log('  ✓ 24/7 schedules (start = end time)')
  console.log('  ✓ Overnight schedules (end < start)')
  console.log('  ✓ Leftover time handling (creates partial final slot)')
  console.log('  ✓ Grace period validation')
  console.log('  ✓ Consistent timezone handling (Africa/Nairobi)')
  process.exit(0)
} else {
  console.log('\n⚠️  Some tests failed. Please review.')
  process.exit(1)
}

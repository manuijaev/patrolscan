// Background jobs for patrol system
import cron from 'node-cron'
import { closeExpiredRounds, generateOpenRounds } from '../utils/rounds.js'
import { getAllAdmins } from '../db/models/index.js'
import ScheduleConfig from '../db/models/ScheduleConfig.js'
import sequelize from '../db/config.js'

// Track if open rounds generation is in progress to prevent duplicates
let isGeneratingOpenRounds = false
let pendingTriggerRequest = false // Track if a trigger arrived while running

/**
 * Close expired patrol rounds
 * Runs every 10 minutes
 * 
 * Any round that is still "pending" but past its grace period
 * will be closed as "partial" (some scans) or "missed" (no scans)
 */
export function startCloseExpiredRoundsJob() {
  // Run every 10 minutes
  const schedule = '*/10 * * * *'
  
  cron.schedule(schedule, async () => {
    try {
      console.log('[Job] Checking for expired rounds...')
      const count = await closeExpiredRounds()
      
      if (count > 0) {
        console.log(`[Job] Closed ${count} expired rounds`)
      }
    } catch (error) {
      console.error('[Job] Error closing expired rounds:', error)
    }
  })
  
  console.log('[Jobs] Close expired rounds job scheduled (every 10 minutes)')
}

/**
 * Generate open rounds for SCHEDULED mode
 * Runs daily at midnight Nairobi time
 * Per-organization: runs for each admin separately
 * 
 * Creates open rounds for today and tomorrow for any checkpoints
 * not assigned to guards during each time slot
 */
export function startGenerateOpenRoundsJob() {
  // Run at midnight Nairobi time (using timezone option)
  const schedule = '0 0 * * *' // Midnight in Africa/Nairobi timezone
  
  cron.schedule(schedule, async () => {
    console.log('[Job] Generating open rounds for SCHEDULED mode...')
    await runGenerateOpenRoundsForAllAdmins()
  }, {
    timezone: 'Africa/Nairobi'
  })
  
  console.log('[Jobs] Generate open rounds job scheduled (daily at 00:00 Africa/Nairobi time)')
}

/**
 * Run open rounds generation for all admins (per-organization)
 */
async function runGenerateOpenRoundsForAllAdmins() {
  const admins = await getAllAdmins()
  
  for (const admin of admins) {
    if (admin.patrolMode !== 'SCHEDULED') {
      continue // Skip FREE mode admins
    }
    
    const transaction = await sequelize.transaction()
    
    try {
      // Get schedule config for this admin
      const scheduleConfig = await ScheduleConfig.findOne({
        where: { adminId: admin.id },
        transaction
      })
      
      if (!scheduleConfig) {
        console.log(`[Job] Admin ${admin.id} has no schedule config, skipping`)
        await transaction.rollback()
        continue
      }
      
      // Generate open rounds for today and tomorrow
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      
      const dayAfterTomorrow = new Date(today)
      dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2)
      
      const openRounds = await generateOpenRounds(
        admin.id,
        scheduleConfig,
        today,
        dayAfterTomorrow,
        transaction
      )
      
      await transaction.commit()
      
      if (openRounds.length > 0) {
        console.log(`[Job] Created ${openRounds.length} open rounds for admin ${admin.id}`)
      }
    } catch (error) {
      await transaction.rollback()
      console.error(`[Job] Error generating open rounds for admin ${admin.id}:`, error)
    }
  }
  
  console.log('[Job] Open rounds generation completed')
}

/**
 * Initialize all patrol background jobs
 */
export function initializePatrolJobs() {
  console.log('[Jobs] Initializing patrol background jobs...')
  
  startCloseExpiredRoundsJob()
  startGenerateOpenRoundsJob()
  
  // Generate open rounds on startup
  setTimeout(async () => {
    try {
      console.log('[Jobs] Generating open rounds on startup...')
      await runGenerateOpenRoundsNow()
    } catch (error) {
      console.error('[Jobs] Error generating open rounds on startup:', error)
    }
  }, 5000) // Wait 5 seconds for server to fully start
  
  console.log('[Jobs] All patrol jobs initialized')
}

/**
 * Run close expired rounds immediately (for testing/manual trigger)
 */
export async function runCloseExpiredRoundsNow() {
  console.log('[Manual] Closing expired rounds...')
  const count = await closeExpiredRounds()
  console.log(`[Manual] Closed ${count} expired rounds`)
  return count
}

/**
 * Run generate open rounds immediately (for testing/manual trigger)
 * Now queues requests that arrive while already running
 */
export async function runGenerateOpenRoundsNow() {
  if (isGeneratingOpenRounds) {
    console.log('[Manual] Open rounds generation already in progress, queuing request')
    pendingTriggerRequest = true
    return 0
  }
  
  isGeneratingOpenRounds = true
  pendingTriggerRequest = false
  
  try {
    console.log('[Manual] Generating open rounds...')
    
    const admins = await getAllAdmins()
    let totalCreated = 0
    
    for (const admin of admins) {
      if (admin.patrolMode !== 'SCHEDULED') {
        continue
      }
      
      const transaction = await sequelize.transaction()
      
      try {
        const scheduleConfig = await ScheduleConfig.findOne({
          where: { adminId: admin.id },
          transaction
        })
        
        if (!scheduleConfig) {
          await transaction.rollback()
          continue
        }
        
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        
        const dayAfterTomorrow = new Date(today)
        dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2)
        
        const openRounds = await generateOpenRounds(
          admin.id,
          scheduleConfig,
          today,
          dayAfterTomorrow,
          transaction
        )
        
        await transaction.commit()
        totalCreated += openRounds.length
      } catch (error) {
        await transaction.rollback()
        console.error(`[Manual] Error generating open rounds for admin ${admin.id}:`, error)
      }
    }
    
    console.log(`[Manual] Created ${totalCreated} open rounds`)
    isGeneratingOpenRounds = false
    
    // If a trigger arrived while we were running, run again
    if (pendingTriggerRequest) {
      console.log('[Manual] Processing queued trigger request')
      setImmediate(() => runGenerateOpenRoundsNow())
    }
    
    return totalCreated
  } catch (error) {
    isGeneratingOpenRounds = false
    console.error('[Manual] Error generating open rounds:', error)
    throw error
  }
}

/**
 * Trigger open rounds generation after assignment or settings changes
 * Safe to call multiple times - prevents duplicates
 */
export async function triggerOpenRoundsGeneration() {
  try {
    await runGenerateOpenRoundsNow()
  } catch (error) {
    console.error('[Trigger] Error generating open rounds:', error)
  }
}

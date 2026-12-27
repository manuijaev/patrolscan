// Settings controller - handles patrol mode and schedule configuration
import { getAdminById, updateAdmin } from '../db/models/index.js'
import { getAllScans } from '../db/models/index.js'
import { generateSlots, validateScheduleConfig } from '../utils/schedule.js'
import ScheduleConfig from '../db/models/ScheduleConfig.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import { triggerOpenRoundsGeneration } from '../jobs/patrol-jobs.js'
import { logActivity } from '../utils/activityLog.js'
import sequelize from '../db/config.js'
import { Op } from 'sequelize'

// Unified endpoint: Update patrol mode and schedule in one transaction
export const updatePatrolSettings = async (req, res) => {
  const transaction = await sequelize.transaction()
  
  try {
    const { patrolMode, scheduleConfig } = req.body
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    // Validate patrol mode
    if (!patrolMode || !['FREE', 'SCHEDULED'].includes(patrolMode)) {
      await transaction.rollback()
      return res.status(400).json({ error: 'patrolMode must be FREE or SCHEDULED' })
    }
    
    const admin = await getAdminById(branchAdminId)
    if (!admin) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Admin not found' })
    }
    
    // If switching to SCHEDULED mode, require and validate schedule config
    if (patrolMode === 'SCHEDULED') {
      if (!scheduleConfig) {
        await transaction.rollback()
        return res.status(400).json({ 
          error: 'scheduleConfig is required when switching to SCHEDULED mode' 
        })
      }
      
      const { startTime, endTime, frequencyMinutes, graceMinutes = 10 } = scheduleConfig
      
      // Validate schedule config
      const errors = validateScheduleConfig({ 
        startTime, 
        endTime, 
        frequencyMinutes, 
        graceMinutes 
      })
      
      if (errors.length > 0) {
        await transaction.rollback()
        return res.status(400).json({ errors })
      }
      
      // Validate that slots can be generated and not too many
      const slots = generateSlots({ startTime, endTime, frequencyMinutes })
      
      if (slots.length === 0) {
        await transaction.rollback()
        return res.status(400).json({ 
          error: 'Invalid schedule: no slots generated. Check your time range and frequency.' 
        })
      }
      
      if (slots.length > 100) {
        await transaction.rollback()
        return res.status(400).json({ 
          error: `Too many slots (${slots.length}). Please increase the frequency.` 
        })
      }
      
      // Save or update schedule config
      const existingConfig = await ScheduleConfig.findOne({
        where: { adminId: branchAdminId },
        transaction
      })
      
      if (existingConfig) {
        await existingConfig.update({
          startTime,
          endTime,
          frequencyMinutes,
          graceMinutes
        }, { transaction })
      } else {
        await ScheduleConfig.create({
          adminId: branchAdminId,
          startTime,
          endTime,
          frequencyMinutes,
          graceMinutes
        }, { transaction })
      }
    }
    
    // Update admin patrol mode
    await admin.update({ patrolMode }, { transaction })
    
    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'settings.update',
      targetType: 'settings',
      targetId:   null,
      details: {
        patrolMode,
        scheduleConfig: scheduleConfig || null
      }
    })
    
    // Commit transaction first
    await transaction.commit()
    
    // Handle open rounds based on mode change (outside transaction, after commit)
    if (patrolMode === 'SCHEDULED') {
      // Trigger open rounds generation for SCHEDULED mode (non-blocking)
      triggerOpenRoundsGeneration().catch(err => 
        console.error('Error triggering open rounds generation:', err)
      )
    } else if (patrolMode === 'FREE') {
      // Delete all future open rounds when switching to FREE mode
      const now = new Date()
      
      // First, find the rounds to delete
      const roundsToDelete = await PatrolRound.findAll({
        where: {
          adminId: branchAdminId,
          assignmentId: null,
          startsAt: { [Op.gte]: now },
          status: 'pending'
        }
      })
      
      const roundIdsToDelete = roundsToDelete.map(r => r.id)
      
      if (roundIdsToDelete.length > 0) {
        // Delete round_checkpoints first (child records)
        await RoundCheckpoint.destroy({
          where: {
            roundId: { [Op.in]: roundIdsToDelete }
          }
        })
        
        // Then delete the rounds (parent records)
        await PatrolRound.destroy({
          where: {
            id: { [Op.in]: roundIdsToDelete }
          }
        })
      }
    }
    
    // Get updated config to return
    const updatedConfig = await ScheduleConfig.findOne({
      where: { adminId: branchAdminId }
    })
    
    res.json({
      message: 'Patrol settings updated successfully',
      patrolMode,
      scheduleConfig: updatedConfig ? {
        id: updatedConfig.id,
        startTime: updatedConfig.startTime,
        endTime: updatedConfig.endTime,
        frequencyMinutes: updatedConfig.frequencyMinutes,
        graceMinutes: updatedConfig.graceMinutes
      } : null,
      note: 'Changes apply to new assignments only. Ongoing shifts continue normally.',
      warnings: patrolMode === 'FREE' ? [
        'Switched to FREE mode: Future open rounds deleted',
        'Existing assignments will complete, but future assignments should be recreated in FREE mode'
      ] : []
    })
  } catch (error) {
    // Only rollback if transaction hasn't been committed yet
    if (!transaction.finished) {
      await transaction.rollback()
    }
    console.error('Error updating patrol settings:', error)
    res.status(500).json({ error: 'Failed to update patrol settings' })
  }
}

// Update patrol mode
export const updatePatrolMode = async (req, res) => {
  try {
    const { patrolMode } = req.body
    const adminId = req.user.id
    
    if (!patrolMode || !['FREE', 'SCHEDULED'].includes(patrolMode)) {
      return res.status(400).json({ error: 'patrolMode must be FREE or SCHEDULED' })
    }
    
    const admin = await getAdminById(adminId)
    if (!admin) {
      return res.status(404).json({ error: 'Admin not found' })
    }
    
    await admin.update({ patrolMode })
    
    res.json({
      message: 'Patrol mode updated successfully',
      patrolMode
    })
  } catch (error) {
    console.error('Error updating patrol mode:', error)
    res.status(500).json({ error: 'Failed to update patrol mode' })
  }
}

// Get current patrol mode
export const getPatrolMode = async (req, res) => {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    const admin = await getAdminById(branchAdminId)
    
    if (!admin) {
      return res.status(404).json({ error: 'Admin not found' })
    }
    
    res.json({
      patrolMode: admin.patrolMode || 'FREE'
    })
  } catch (error) {
    console.error('Error getting patrol mode:', error)
    res.status(500).json({ error: 'Failed to get patrol mode' })
  }
}

// Save schedule config
export const saveScheduleConfig = async (req, res) => {
  try {
    const { startTime, endTime, frequencyMinutes, graceMinutes = 10 } = req.body
    const adminId = req.user.id
    
    // Validate input
    const errors = validateScheduleConfig({ startTime, endTime, frequencyMinutes, graceMinutes })
    if (errors.length > 0) {
      return res.status(400).json({ errors })
    }
    
    // Check for existing config
    const existingConfig = await ScheduleConfig.findOne({
      where: { adminId }
    })
    
    if (existingConfig) {
      // Update existing
      await existingConfig.update({
        startTime,
        endTime,
        frequencyMinutes,
        graceMinutes
      })
      
      res.json({
        message: 'Schedule config updated successfully',
        config: {
          id: existingConfig.id,
          startTime: existingConfig.startTime,
          endTime: existingConfig.endTime,
          frequencyMinutes: existingConfig.frequencyMinutes,
          graceMinutes: existingConfig.graceMinutes
        }
      })
    } else {
      // Create new
      const newConfig = await ScheduleConfig.create({
        adminId,
        startTime,
        endTime,
        frequencyMinutes,
        graceMinutes
      })
      
      res.json({
        message: 'Schedule config created successfully',
        config: {
          id: newConfig.id,
          startTime: newConfig.startTime,
          endTime: newConfig.endTime,
          frequencyMinutes: newConfig.frequencyMinutes,
          graceMinutes: newConfig.graceMinutes
        }
      })
    }
  } catch (error) {
    console.error('Error saving schedule config:', error)
    res.status(500).json({ error: 'Failed to save schedule config' })
  }
}

// Get schedule config
export const getScheduleConfig = async (req, res) => {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const config = await ScheduleConfig.findOne({
      where: { adminId: branchAdminId }
    })
    
    if (!config) {
      return res.json({
        config: null,
        message: 'No schedule config found'
      })
    }
    
    res.json({
      config: {
        id: config.id,
        startTime: config.startTime,
        endTime: config.endTime,
        frequencyMinutes: config.frequencyMinutes,
        graceMinutes: config.graceMinutes || 10,
        createdAt: config.createdAt
      }
    })
  } catch (error) {
    console.error('Error getting schedule config:', error)
    res.status(500).json({ error: 'Failed to get schedule config' })
  }
}

// Preview schedule - generate slots without saving
export const previewSchedule = async (req, res) => {
  try {
    const { startTime, endTime, frequencyMinutes } = req.body
    
    // Validate input
    const errors = validateScheduleConfig({ startTime, endTime, frequencyMinutes })
    if (errors.length > 0) {
      return res.status(400).json({ errors })
    }
    
    const slots = generateSlots({ startTime, endTime, frequencyMinutes })
    
    // Limit slots to prevent abuse
    if (slots.length > 100) {
      return res.status(400).json({ 
        error: `Too many slots (${slots.length}). Please increase the frequency.`
      })
    }
    
    res.json({
      totalSlots: slots.length,
      slots
    })
  } catch (error) {
    console.error('Error previewing schedule:', error)
    res.status(500).json({ error: 'Failed to preview schedule' })
  }
}

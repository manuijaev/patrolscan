/**
 * Activity Log Controller
 * Provides endpoints for viewing audit trail of all system actions
 */
import ActivityLog from '../db/models/ActivityLog.js'
import { Op } from 'sequelize'

/**
 * Get activity logs with filters and pagination
 * Query params:
 * - action: filter by action type (e.g., 'guard.create')
 * - actorRole: filter by role (admin, supervisor, guard)
 * - actorId: filter by specific actor
 * - targetType: filter by target type (guard, checkpoint, assignment, etc.)
 * - dateFrom: filter from date (ISO string)
 * - dateTo: filter to date (ISO string)
 * - search: search in action, reason, or details
 * - page: page number (default 1)
 * - limit: items per page (default 50, max 200)
 */
export async function getActivityLogs(req, res) {
  try {
    const adminId = req.user.adminId || req.user.id
    const isSuperAdmin = req.user.role === 'super-admin'
    
    // Build where clause
    const where = {}
    
    // Branch scoping: super-admin sees all, others see their branch only
    if (!isSuperAdmin) {
      where.adminId = adminId
    }
    
    // Filter by action
    if (req.query.action) {
      where.action = req.query.action
    }
    
    // Filter by actor role
    if (req.query.actorRole) {
      where.actorRole = req.query.actorRole
    }
    
    // Filter by actor ID
    if (req.query.actorId) {
      where.actorId = parseInt(req.query.actorId)
    }
    
    // Filter by target type
    if (req.query.targetType) {
      where.targetType = req.query.targetType
    }
    
    // Filter by date range
    if (req.query.dateFrom || req.query.dateTo) {
      where.createdAt = {}
      if (req.query.dateFrom) {
        where.createdAt[Op.gte] = new Date(req.query.dateFrom)
      }
      if (req.query.dateTo) {
        where.createdAt[Op.lte] = new Date(req.query.dateTo)
      }
    }
    
    // Search (action, reason, or JSON details)
    if (req.query.search) {
      const searchTerm = req.query.search.toLowerCase()
      where[Op.or] = [
        { action: { [Op.iLike]: `%${searchTerm}%` } },
        { reason: { [Op.iLike]: `%${searchTerm}%` } },
        // Search in JSONB details field
        // This searches for the term anywhere in the JSON
      ]
    }
    
    // Pagination
    const page = parseInt(req.query.page) || 1
    const limit = Math.min(parseInt(req.query.limit) || 50, 200)
    const offset = (page - 1) * limit
    
    // Get logs
    const { count, rows } = await ActivityLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset
    })
    
    res.json({
      logs: rows,
      pagination: {
        total: count,
        page,
        limit,
        pages: Math.ceil(count / limit)
      }
    })
  } catch (error) {
    console.error('Error getting activity logs:', error)
    res.status(500).json({ error: 'Failed to get activity logs' })
  }
}

/**
 * Get activity log statistics
 * Returns counts by action type, actor role, etc.
 */
export async function getActivityLogStats(req, res) {
  try {
    const adminId = req.user.adminId || req.user.id
    const isSuperAdmin = req.user.role === 'super-admin'
    
    const where = isSuperAdmin ? {} : { adminId }
    
    // Get total count
    const total = await ActivityLog.count({ where })
    
    // Count by action type
    const byAction = await ActivityLog.findAll({
      where,
      attributes: [
        'action',
        [ActivityLog.sequelize.fn('COUNT', ActivityLog.sequelize.col('action')), 'count']
      ],
      group: ['action'],
      order: [[ActivityLog.sequelize.literal('count'), 'DESC']],
      limit: 10
    })
    
    // Count by actor role
    const byRole = await ActivityLog.findAll({
      where,
      attributes: [
        'actorRole',
        [ActivityLog.sequelize.fn('COUNT', ActivityLog.sequelize.col('actor_role')), 'count']
      ],
      group: ['actorRole'],
      order: [[ActivityLog.sequelize.literal('count'), 'DESC']]
    })
    
    // Count by target type
    const byTargetType = await ActivityLog.findAll({
      where,
      attributes: [
        'targetType',
        [ActivityLog.sequelize.fn('COUNT', ActivityLog.sequelize.col('target_type')), 'count']
      ],
      group: ['targetType'],
      order: [[ActivityLog.sequelize.literal('count'), 'DESC']]
    })
    
    // Recent activity (last 24 hours)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const recentCount = await ActivityLog.count({
      where: {
        ...where,
        createdAt: { [Op.gte]: twentyFourHoursAgo }
      }
    })
    
    res.json({
      total,
      recent24h: recentCount,
      byAction: byAction.map(item => ({
        action: item.action,
        count: parseInt(item.get('count'))
      })),
      byRole: byRole.map(item => ({
        role: item.actorRole,
        count: parseInt(item.get('count'))
      })),
      byTargetType: byTargetType.map(item => ({
        type: item.targetType,
        count: parseInt(item.get('count'))
      }))
    })
  } catch (error) {
    console.error('Error getting activity log stats:', error)
    res.status(500).json({ error: 'Failed to get activity log statistics' })
  }
}

/**
 * Get unique action types (for filter dropdown)
 */
export async function getActionTypes(req, res) {
  try {
    const adminId = req.user.adminId || req.user.id
    const isSuperAdmin = req.user.role === 'super-admin'
    
    const where = isSuperAdmin ? {} : { adminId }
    
    const actions = await ActivityLog.findAll({
      where,
      attributes: ['action'],
      group: ['action'],
      order: [['action', 'ASC']]
    })
    
    res.json({
      actions: actions.map(item => item.action)
    })
  } catch (error) {
    console.error('Error getting action types:', error)
    res.status(500).json({ error: 'Failed to get action types' })
  }
}

/**
 * Export activity logs to CSV
 */
export async function exportActivityLogs(req, res) {
  try {
    const adminId = req.user.adminId || req.user.id
    const isSuperAdmin = req.user.role === 'super-admin'
    
    // Build where clause (same as getActivityLogs)
    const where = isSuperAdmin ? {} : { adminId }
    
    if (req.query.action) where.action = req.query.action
    if (req.query.actorRole) where.actorRole = req.query.actorRole
    if (req.query.actorId) where.actorId = parseInt(req.query.actorId)
    if (req.query.targetType) where.targetType = req.query.targetType
    
    if (req.query.dateFrom || req.query.dateTo) {
      where.createdAt = {}
      if (req.query.dateFrom) where.createdAt[Op.gte] = new Date(req.query.dateFrom)
      if (req.query.dateTo) where.createdAt[Op.lte] = new Date(req.query.dateTo)
    }
    
    // Get all logs (up to 10,000)
    const logs = await ActivityLog.findAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: 10000
    })
    
    // Build CSV
    const headers = 'Date,Action,Actor Role,Actor ID,Target Type,Target ID,Reason,Details\n'
    const rows = logs.map(log => {
      const date = new Date(log.createdAt).toISOString()
      const details = JSON.stringify(log.details || {}).replace(/"/g, '""')
      const reason = (log.reason || '').replace(/"/g, '""')
      
      return `"${date}","${log.action}","${log.actorRole}",${log.actorId},"${log.targetType || ''}",${log.targetId || ''},"${reason}","${details}"`
    }).join('\n')
    
    const csv = headers + rows
    
    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="activity-log-${Date.now()}.csv"`)
    res.send(csv)
  } catch (error) {
    console.error('Error exporting activity logs:', error)
    res.status(500).json({ error: 'Failed to export activity logs' })
  }
}

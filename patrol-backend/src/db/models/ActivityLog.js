import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const ActivityLog = sequelize.define('ActivityLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  adminId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'admin_id'
  },
  actorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'actor_id'
  },
  actorRole: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'actor_role'
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  targetType: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'target_type'
  },
  targetId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'target_id'
  },
  details: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  }
}, {
  tableName: 'activity_log',
  timestamps: false
})

export default ActivityLog

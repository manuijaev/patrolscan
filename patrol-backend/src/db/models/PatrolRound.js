import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const PatrolRound = sequelize.define('PatrolRound', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  adminId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'admin_id',
    references: {
      model: 'admins',
      key: 'id'
    }
  },
  assignmentId: {
    type: DataTypes.INTEGER,
    allowNull: true, // NULL for open rounds
    field: 'assignment_id',
    references: {
      model: 'assignments',
      key: 'id'
    }
  },
  startsAt: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'starts_at'
  },
  endsAt: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'ends_at'
  },
  graceMinutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'grace_minutes'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'pending',
    field: 'status',
    validate: {
      isIn: [['pending', 'completed', 'completed_late', 'partial', 'missed', 'cancelled']]
    }
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'updated_at'
  }
}, {
  tableName: 'patrol_rounds',
  timestamps: false
})

export default PatrolRound

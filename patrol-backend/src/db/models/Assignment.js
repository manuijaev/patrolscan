import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const Assignment = sequelize.define('Assignment', {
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
  guardId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'guard_id',
    references: {
      model: 'guards',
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
  mode: {
    type: DataTypes.STRING(20),
    allowNull: false,
    validate: {
      isIn: [['FREE', 'SCHEDULED']]
    }
  },
  scheduleSnapshot: {
    type: DataTypes.JSONB,
    allowNull: true,
    field: 'schedule_snapshot'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'upcoming',
    field: 'status',
    validate: {
      isIn: [['upcoming', 'in_progress', 'completed', 'partial', 'missed', 'cancelled']]
    }
  },
  replacesAssignmentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'replaces_assignment_id',
    references: {
      model: 'assignments',
      key: 'id'
    }
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  cancelledReason: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'cancelled_reason'
  },
  createdBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'created_by'
  },
  supervisorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'supervisor_id'
  },
  cancelledBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cancelled_by'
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
  tableName: 'assignments',
  timestamps: false
})

export default Assignment

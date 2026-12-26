import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const AssignmentCheckpoint = sequelize.define('AssignmentCheckpoint', {
  assignmentId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    field: 'assignment_id',
    references: {
      model: 'assignments',
      key: 'id'
    }
  },
  checkpointId: {
    type: DataTypes.TEXT,
    allowNull: false,
    primaryKey: true,
    field: 'checkpoint_id'
  }
}, {
  tableName: 'assignment_checkpoints',
  timestamps: false
})

export default AssignmentCheckpoint

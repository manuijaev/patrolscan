import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const Guard = sequelize.define('Guard', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  pin: {
    type: DataTypes.STRING,
    allowNull: false
  },
  pinPlaintext: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'pin_plaintext'
  },
  role: {
    type: DataTypes.STRING,
    defaultValue: 'guard'
  },
  supervisorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'supervisor_id'  // Map to snake_case column
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  assignedCheckpoints: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  checkpointResetDates: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  pinResetToken: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null
  },
  pinResetTokenExpiry: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null
  }
}, {
  tableName: 'guards',
  timestamps: false
})

export default Guard

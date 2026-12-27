import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const RoundCheckpoint = sequelize.define('RoundCheckpoint', {
  roundId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    primaryKey: true,
    field: 'round_id',
    references: {
      model: 'patrol_rounds',
      key: 'id'
    }
  },
  checkpointId: {
    type: DataTypes.TEXT,
    allowNull: false,
    primaryKey: true,
    field: 'checkpoint_id'
  },
  scanId: {
    type: DataTypes.TEXT,
    allowNull: true,
    unique: true,
    field: 'scan_id'
  },
  onTime: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    field: 'on_time'
  },
  scannedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'scanned_at'
  }
}, {
  tableName: 'round_checkpoints',
  timestamps: false
})

export default RoundCheckpoint

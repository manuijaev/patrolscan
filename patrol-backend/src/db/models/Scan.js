import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const Scan = sequelize.define('Scan', {
  id: {
    type: DataTypes.STRING,
    primaryKey: true
  },
  guardId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  checkpointId: {
    type: DataTypes.STRING,
    allowNull: false
  },
  scannedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  result: {
    type: DataTypes.STRING,
    defaultValue: 'passed'
  },
  failureReason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  location: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  imageUrl: {
    type: DataTypes.STRING,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  // Emergency alert flag - when guard triggers emergency alert
  isAlert: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  alertAcknowledged: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  // Phase 2: Deduplication and round tracking
  clientScanId: {
    type: DataTypes.UUID,
    allowNull: true,
    unique: true,
    field: 'client_scan_id'
  },
  receivedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'received_at'
  },
  flag: {
    type: DataTypes.STRING(50),
    allowNull: true,
    // Possible flags: duplicate, off_route, not_your_assignment, outside_window
  }
}, {
  tableName: 'scans',
  timestamps: false
})

export default Scan

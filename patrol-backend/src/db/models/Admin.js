import { DataTypes } from 'sequelize'
import sequelize from '../config.js'

const Admin = sequelize.define('Admin', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  name: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null
  },
  avatar: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: null
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false
  },
  role: {
    type: DataTypes.STRING,
    defaultValue: 'admin',
    validate: {
      isIn: [['super-admin', 'admin', 'supervisor']]
    }
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  patrolMode: {
    type: DataTypes.STRING,
    defaultValue: 'FREE',
    validate: {
      isIn: [['FREE', 'SCHEDULED']]
    }
  },
  resetToken: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null
  },
  resetTokenExpiry: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null
  },
  inviteToken: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: null
  },
  inviteTokenExpiry: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null
  },
  inviteAccepted: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  managerId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: null,
    field: 'manager_id'
  }
}, {
  tableName: 'admins',
  timestamps: false,
  indexes: [
    {
      unique: true,
      fields: ['role'],
      where: {
        role: 'super-admin'
      },
      name: 'unique_super_admin'
    }
  ]
})

export default Admin

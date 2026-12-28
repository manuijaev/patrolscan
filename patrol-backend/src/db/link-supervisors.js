import sequelize from './config.js'
import Admin from './models/Admin.js'

// Tables whose rows are owned by a branch through admin_id
const BRANCH_TABLES = ['checkpoints', 'assignments', 'patrol_rounds', 'activity_log']

/**
 * Supervisors invited before invites recorded manager_id have no manager, so
 * their records are stamped with their own ID and their admin can't see them.
 * Who invited them was never stored, so only link when there is exactly one
 * admin. Safe to run on every deploy.
 */
export async function linkOrphanSupervisors() {
  const orphans = await Admin.findAll({ where: { role: 'supervisor', managerId: null } })
  if (!orphans.length) return

  const admins = await Admin.findAll({ where: { role: 'admin' } })
  if (admins.length !== 1) {
    console.log(`${orphans.length} supervisor(s) have no manager and there are ${admins.length} admins; not linking.`)
    return
  }
  const [admin] = admins

  for (const supervisor of orphans) {
    await sequelize.transaction(async (transaction) => {
      for (const table of BRANCH_TABLES) {
        await sequelize.query(
          `UPDATE "${table}" SET admin_id = :adminId WHERE admin_id = :supervisorId`,
          { replacements: { adminId: admin.id, supervisorId: supervisor.id }, transaction }
        )
      }
      await supervisor.update({ managerId: admin.id }, { transaction })
    })
    console.log(`Linked supervisor ${supervisor.id} to admin ${admin.id}`)
  }
}

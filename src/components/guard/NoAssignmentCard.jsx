import { IconClipboardList } from '@tabler/icons-react'

export default function NoAssignmentCard() {
  return (
    <div className="bg-zinc-900 rounded-xl p-6 text-center border border-zinc-800">
      <IconClipboardList size={48} className="mx-auto mb-3 text-zinc-600" />
      <p className="text-lg font-semibold mb-2">No assignment right now</p>
      <p className="text-sm text-zinc-400">Contact your supervisor to get assigned to a patrol.</p>
    </div>
  )
}

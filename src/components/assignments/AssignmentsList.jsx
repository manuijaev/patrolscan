import AssignmentRow from './AssignmentRow'

export default function AssignmentsList({ 
  assignments, 
  guards,
  checkpoints,
  mode,
  onEdit,
  onReassign,
  onCancel,
  onDelete
}) {
  if (assignments.length === 0) {
    return (
      <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded-lg p-12 text-center">
        <p className="text-[color:var(--text-secondary)]">No assignments found</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {assignments.map(assignment => (
        <AssignmentRow
          key={assignment.id}
          assignment={assignment}
          guards={guards}
          checkpoints={checkpoints}
          mode={mode}
          onEdit={onEdit}
          onReassign={onReassign}
          onCancel={onCancel}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}

export default function Panel({ children, className = '', padded = true }) {
  return (
    <div className={`ui-panel ${padded ? 'p-5' : ''} ${className}`.trim()}>
      {children}
    </div>
  )
}

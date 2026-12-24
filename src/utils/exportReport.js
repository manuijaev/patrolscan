import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// ─── Brand tokens (matches app theme) ────────────────────────────────────────
const NAV        = [17, 17, 17]       // --nav / sidebar bg
const ACCENT     = [193, 18, 31]      // --accent (red)
const ACCENT_STR = [155, 14, 24]      // --accent-strong
const WHITE      = [255, 255, 255]
const OFF_WHITE  = [245, 245, 245]    // --text-dark
const MUTED      = [163, 163, 163]    // --nav-muted
const BORDER_DK  = [46, 46, 46]       // --border-dark
const PANEL_DK   = [22, 22, 22]       // --panel-dark

// Status colors kept legible on white/light backgrounds
const PASS_FG    = [15, 110, 86]
const PASS_BG    = [220, 243, 234]
const FAIL_FG    = [163, 45, 45]
const FAIL_BG    = [252, 235, 235]
const WARN_FG    = [133, 79, 11]
const WARN_BG    = [250, 238, 218]

// Row stripe for tables
const ROW_ALT    = [249, 249, 249]

// ─── drawHeader ───────────────────────────────────────────────────────────────
// Dark top bar + red accent line on every page
function drawHeader(doc, title, subtitle) {
  const W = doc.internal.pageSize.getWidth()

  doc.setFillColor(...NAV)
  doc.rect(0, 0, W, 18, 'F')

  doc.setFillColor(...ACCENT)
  doc.rect(0, 18, W, 1.5, 'F')

  // Wordmark: "Patrol" off-white, "Scan" accent-red
  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...OFF_WHITE)
  doc.text('Patrol', 14, 12)
  doc.setTextColor(...ACCENT)
  doc.text('Scan', 14 + doc.getTextWidth('Patrol'), 12)

  // Centre title
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(title, W / 2, 12, { align: 'center' })

  // Right subtitle
  doc.setFontSize(7.5)
  doc.setTextColor(...MUTED)
  doc.text(subtitle, W - 14, 12, { align: 'right' })
}

// ─── drawFooter ───────────────────────────────────────────────────────────────
function drawFooter(doc) {
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const total = doc.internal.getNumberOfPages()

  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFillColor(...NAV)
    doc.rect(0, H - 10, W, 10, 'F')
    doc.setFillColor(...ACCENT)
    doc.rect(0, H - 10, W, 0.8, 'F')
    doc.setFontSize(7)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...MUTED)
    doc.text('PatrolScan — Security Operations', 14, H - 3.5)
    doc.text(`Page ${i} of ${total}`, W - 14, H - 3.5, { align: 'right' })
  }
}

// ─── drawSectionLabel ─────────────────────────────────────────────────────────
function drawSectionLabel(doc, text, y) {
  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...MUTED)
  doc.text(text.toUpperCase(), 14, y)
  // thin red underline
  doc.setDrawColor(...ACCENT)
  doc.setLineWidth(0.4)
  doc.line(14, y + 1.2, 14 + doc.getTextWidth(text.toUpperCase()), y + 1.2)
}

// ─── drawKPI ─────────────────────────────────────────────────────────────────
function drawKPI(doc, x, y, w, h, label, value, subtext, valueFg = [17, 17, 17]) {
  // Background
  doc.setFillColor(250, 250, 250)
  doc.rect(x, y, w, h, 'F')
  // Top accent bar
  doc.setFillColor(...ACCENT)
  doc.rect(x, y, w, 1.5, 'F')
  // Border
  doc.setDrawColor(220, 220, 220)
  doc.setLineWidth(0.3)
  doc.rect(x, y, w, h, 'S')

  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(label.toUpperCase(), x + 5, y + 9)

  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...valueFg)
  doc.text(String(value), x + 5, y + 20)

  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(subtext, x + 5, y + 27)
}

// ─── Shared table styles ──────────────────────────────────────────────────────
const HEAD_STYLE = { fillColor: NAV, textColor: OFF_WHITE, fontStyle: 'bold', fontSize: 8 }
const BODY_STYLE = { fontSize: 8.5, cellPadding: 3.5, font: 'helvetica' }

// ─── Main export ──────────────────────────────────────────────────────────────
export function exportPatrolReport(scans, meta = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()

  const title       = meta.title     || 'Patrol Activity Report'
  const dateRange   = meta.dateRange || 'All Dates'
  const generatedBy = meta.generatedBy || 'PatrolScan Admin'
  const generated   = new Date().toLocaleString('en-KE', { dateStyle: 'long', timeStyle: 'short' })

  // ── Stats ────────────────────────────────────────────────────────────────
  const total  = scans.length
  const passed = scans.filter(s => s.result === 'passed').length
  const failed = total - passed
  const rate   = total ? Math.round((passed / total) * 100) : 0

  // Per-guard
  const guardMap = {}
  const guardTimes = {}
  scans.forEach(s => {
    const g = s.guardName || 'Unknown'
    if (!guardMap[g]) guardMap[g] = { pass: 0, fail: 0 }
    s.result === 'passed' ? guardMap[g].pass++ : guardMap[g].fail++
    const t = s.scannedAt
    if (!guardTimes[g]) guardTimes[g] = { first: t, last: t }
    else {
      if (t < guardTimes[g].first) guardTimes[g].first = t
      if (t > guardTimes[g].last)  guardTimes[g].last  = t
    }
  })

  // Per-checkpoint
  const cpMap = {}
  scans.forEach(s => {
    const cp = s.checkpointName || 'Unknown'
    if (!cpMap[cp]) cpMap[cp] = { pass: 0, fail: 0 }
    s.result === 'passed' ? cpMap[cp].pass++ : cpMap[cp].fail++
  })

  // ── Helpers ───────────────────────────────────────────────────────────────
  const fmtDate = iso => {
    try { return new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) }
    catch { return '' }
  }
  const fmtTime = iso => {
    try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
    catch { return '' }
  }
  const fmtDT = iso => {
    try {
      return new Date(iso).toLocaleString('en-KE', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    } catch { return '-' }
  }
  const fmtM = v => (typeof v === 'number' && !Number.isNaN(v)) ? `${v.toFixed(1)}m` : 'N/A'

  // ════════════════════════════════════════════════════════════════════════
  // PAGE 1 — COVER + SUMMARY
  // ════════════════════════════════════════════════════════════════════════
  drawHeader(doc, title, dateRange)

  let y = 26

  // ── Report info block ──────────────────────────────────────────────────
  doc.setFillColor(250, 250, 250)
  doc.setDrawColor(220, 220, 220)
  doc.setLineWidth(0.3)
  doc.rect(14, y, W - 28, 24, 'FD')

  // Red left bar
  doc.setFillColor(...ACCENT)
  doc.rect(14, y, 2.5, 24, 'F')

  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(17, 17, 17)
  doc.text(title, 21, y + 9)

  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(`Period: ${dateRange}`, 21, y + 16)
  doc.text(`Generated: ${generated}`, 21, y + 21)
  doc.text(`By: ${generatedBy}`, W / 2, y + 16)
  if (meta.filters && meta.filters.length) {
    doc.text(`Filters: ${meta.filters.join(', ')}`, W / 2, y + 21)
  }

  y += 30

  // ── KPI row ────────────────────────────────────────────────────────────
  drawSectionLabel(doc, 'Overview', y)
  y += 6

  const kpiW = (W - 32) / 4 - 2
  drawKPI(doc, 14,                    y, kpiW, 32, 'Total Scans', total,    'Events logged',          [17, 17, 17])
  drawKPI(doc, 14 + (kpiW+3),         y, kpiW, 32, 'Passed',      passed,   `${rate}% success`,       PASS_FG)
  drawKPI(doc, 14 + (kpiW+3)*2,       y, kpiW, 32, 'Failed',      failed,   `${100-rate}% failure`,   FAIL_FG)
  drawKPI(doc, 14 + (kpiW+3)*3,       y, kpiW, 32, 'Compliance',  `${rate}%`,
    rate >= 85 ? 'On target' : 'Below 85% target',
    rate >= 85 ? PASS_FG : WARN_FG
  )
  y += 38

  // ── Guard performance table ────────────────────────────────────────────
  drawSectionLabel(doc, 'Guard Performance', y)
  y += 5

  const guardRows = Object.entries(guardMap)
    .map(([name, s]) => {
      const t   = s.pass + s.fail
      const pct = Math.round((s.pass / t) * 100)
      const gt  = guardTimes[name]
      return [
        name,
        String(t),
        String(s.pass),
        String(s.fail),
        `${pct}%`,
        pct >= 85 ? 'Good' : pct >= 60 ? 'Average' : 'Poor',
        gt ? fmtDT(gt.first) : '—',
        gt ? fmtDT(gt.last)  : '—',
      ]
    })
    .sort((a, b) => parseFloat(b[4]) - parseFloat(a[4]))

  autoTable(doc, {
    startY: y,
    head: [['Guard', 'Total', 'Passed', 'Failed', 'Rate', 'Status', 'First Scan', 'Last Scan']],
    body: guardRows,
    margin: { left: 14, right: 14 },
    styles: BODY_STYLE,
    headStyles: HEAD_STYLE,
    columnStyles: {
      0: { fontStyle: 'bold' },
      4: { fontStyle: 'bold' },
      5: { fontStyle: 'bold' },
    },
    didParseCell(d) {
      if (d.section === 'body' && d.column.index === 5) {
        const v = d.cell.raw
        if (v === 'Good')    { d.cell.styles.textColor = PASS_FG; d.cell.styles.fillColor = PASS_BG }
        if (v === 'Poor')    { d.cell.styles.textColor = FAIL_FG; d.cell.styles.fillColor = FAIL_BG }
        if (v === 'Average') { d.cell.styles.textColor = WARN_FG; d.cell.styles.fillColor = WARN_BG }
      }
    },
    alternateRowStyles: { fillColor: ROW_ALT },
  })

  y = doc.lastAutoTable.finalY + 10

  // ── Checkpoint breakdown ───────────────────────────────────────────────
  drawSectionLabel(doc, 'Checkpoint Breakdown', y)
  y += 5

  const cpRows = Object.entries(cpMap)
    .map(([name, s]) => {
      const t   = s.pass + s.fail
      const pct = Math.round((s.pass / t) * 100)
      return [name, String(t), String(s.pass), String(s.fail), `${pct}%`]
    })
    .sort((a, b) => parseInt(b[1]) - parseInt(a[1]))

  autoTable(doc, {
    startY: y,
    head: [['Checkpoint', 'Total', 'Passed', 'Failed', 'Pass Rate']],
    body: cpRows,
    margin: { left: 14, right: 14 },
    styles: BODY_STYLE,
    headStyles: HEAD_STYLE,
    columnStyles: { 0: { fontStyle: 'bold' }, 4: { fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: ROW_ALT },
  })

  // ════════════════════════════════════════════════════════════════════════
  // PAGE 2 — FULL SCAN LOG
  // ════════════════════════════════════════════════════════════════════════
  doc.addPage()
  drawHeader(doc, 'Full Scan Log', dateRange)
  y = 26

  drawSectionLabel(doc, 'Detailed Scan Log', y)
  y += 5

  const logRows = scans.map(s => [
    fmtDate(s.scannedAt),
    fmtTime(s.scannedAt),
    s.guardName       || 'Unknown',
    s.checkpointName  || 'Unknown',
    s.result === 'passed' ? 'Passed' : 'Failed',
    s.failureReason || s.resultDetails?.reason || '',
    fmtM(s.resultDetails?.gpsAccuracy),
  ])

  autoTable(doc, {
    startY: y,
    head: [['Date', 'Time', 'Guard', 'Checkpoint', 'Result', 'Reason', 'GPS']],
    body: logRows,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 7.5, cellPadding: 3, overflow: 'linebreak', font: 'helvetica' },
    headStyles: HEAD_STYLE,
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 16 },
      2: { cellWidth: 26 },
      3: { cellWidth: 32 },
      4: { cellWidth: 16 },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 18 },
    },
    didParseCell(d) {
      if (d.section === 'body' && d.column.index === 4) {
        const v = d.cell.raw
        if (v === 'Passed') { d.cell.styles.textColor = PASS_FG; d.cell.styles.fillColor = PASS_BG; d.cell.styles.fontStyle = 'bold' }
        if (v === 'Failed') { d.cell.styles.textColor = FAIL_FG; d.cell.styles.fillColor = FAIL_BG; d.cell.styles.fontStyle = 'bold' }
      }
    },
    alternateRowStyles: { fillColor: ROW_ALT },
    didDrawPage() { drawHeader(doc, 'Full Scan Log', dateRange) },
  })

  // ════════════════════════════════════════════════════════════════════════
  // PAGE 3 — DATA-DRIVEN ISSUES (only if any exist)
  // ════════════════════════════════════════════════════════════════════════
  const issues = []

  const unknownCount = scans.filter(s =>
    (s.checkpointName || '').toLowerCase() === 'unknown' ||
    (s.checkpointName || '').toLowerCase() === 'unknown checkpoint'
  ).length
  if (unknownCount > 0) {
    issues.push({
      severity: 'High',
      title: `${unknownCount} scan${unknownCount > 1 ? 's' : ''} hit an unregistered checkpoint`,
      detail: `${Math.round((unknownCount / total) * 100)}% of scans returned "Unknown Checkpoint". ` +
              'Register the QR codes under Checkpoints before the next patrol cycle.',
    })
  }

  if (rate < 85 && total >= 5) {
    issues.push({
      severity: 'High',
      title: `Compliance at ${rate}% — target is 85%+`,
      detail: `${failed} of ${total} scans failed. Review the GPS radius settings per checkpoint ` +
              'and check guard device accuracy in open vs. indoor areas.',
    })
  }

  Object.entries(guardMap).forEach(([name, s]) => {
    const t   = s.pass + s.fail
    const pct = Math.round((s.pass / t) * 100)
    if (pct < 50 && t >= 4) {
      issues.push({
        severity: 'Medium',
        title: `${name} — ${pct}% pass rate (${s.fail} failure${s.fail > 1 ? 's' : ''} in ${t} attempts)`,
        detail: 'Verify the guard\'s device GPS is functioning and confirm they are reaching the correct physical location.',
      })
    }
  })

  const outOfRange = scans.filter(s =>
    (s.failureReason || s.resultDetails?.reason || '').toLowerCase().includes('out of range')
  ).length
  if (outOfRange > 0) {
    issues.push({
      severity: 'Medium',
      title: `${outOfRange} "Out of Range" failure${outOfRange > 1 ? 's' : ''}`,
      detail: 'Guards are scanning from outside the allowed GPS radius. Adjust the checkpoint radius or review patrol routes.',
    })
  }

  const scheduleViolations = scans.filter(s =>
    (s.failureReason || s.resultDetails?.reason || '').toLowerCase().includes('scheduled hours')
  ).length
  if (scheduleViolations > 0) {
    issues.push({
      severity: 'Medium',
      title: `${scheduleViolations} scan${scheduleViolations > 1 ? 's' : ''} outside scheduled hours`,
      detail: 'Review the schedule configuration, or switch the checkpoint to FREE mode if round timing is flexible.',
    })
  }

  if (issues.length === 0) {
    // No issues page — wrap up
    drawFooter(doc)
    doc.save(`PatrolScan_Report_${new Date().toISOString().slice(0, 10)}.pdf`)
    return
  }

  doc.addPage()
  drawHeader(doc, 'Issues', dateRange)
  y = 26

  drawSectionLabel(doc, `${issues.length} Issue${issues.length > 1 ? 's' : ''} Found`, y)
  y += 7

  const sevFg = { High: FAIL_FG, Medium: WARN_FG, Low: PASS_FG }
  const sevBg = { High: FAIL_BG, Medium: WARN_BG, Low: PASS_BG }

  issues.forEach(issue => {
    const fg = sevFg[issue.severity]
    const bg = sevBg[issue.severity]

    // Measure text height first
    const detailLines = doc.splitTextToSize(issue.detail, W - 50)
    const boxH = 10 + detailLines.length * 5 + 5

    doc.setFillColor(...bg)
    doc.setDrawColor(220, 220, 220)
    doc.setLineWidth(0.3)
    doc.rect(14, y, W - 28, boxH, 'FD')

    // severity bar
    doc.setFillColor(...fg)
    doc.rect(14, y, 2.5, boxH, 'F')

    // severity label
    doc.setFontSize(7)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...fg)
    doc.text(issue.severity.toUpperCase(), 21, y + 6)

    // title
    doc.setFontSize(9)
    doc.setTextColor(17, 17, 17)
    doc.text(issue.title, 21 + doc.getTextWidth(issue.severity.toUpperCase() + '  '), y + 6)

    // detail
    doc.setFontSize(7.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...[100, 100, 100])
    doc.text(detailLines, 21, y + 12)

    y += boxH + 5
  })

  drawFooter(doc)
  doc.save(`PatrolScan_Report_${new Date().toISOString().slice(0, 10)}.pdf`)
}

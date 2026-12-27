import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// ─── REDESIGNED PATROL LOGS REPORT ────────────────────────────────────────────
// Matches the sample PDF: clean, professional, A4 format
// All dates/times in Africa/Nairobi timezone

// Brand colors
const ACCENT = [193, 18, 31] // PatrolScan red
const BLACK = [0, 0, 0]
const GRAY = [100, 100, 100]
const LIGHT_GRAY = [200, 200, 200]
const RED_TEXT = [220, 38, 38]

// ─── Format dates/times in Africa/Nairobi timezone ───────────────────────────
function formatNairobiDate(isoString) {
  if (!isoString) return 'Not recorded'
  try {
    return new Date(isoString).toLocaleString('en-KE', {
      timeZone: 'Africa/Nairobi',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
  } catch {
    return 'Invalid date'
  }
}

function formatNairobiTime(isoString) {
  if (!isoString) return 'Not recorded'
  try {
    return new Date(isoString).toLocaleString('en-KE', {
      timeZone: 'Africa/Nairobi',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  } catch {
    return 'Invalid time'
  }
}

function formatNairobiDateTime(isoString) {
  if (!isoString) return 'Not recorded'
  try {
    return new Date(isoString).toLocaleString('en-KE', {
      timeZone: 'Africa/Nairobi',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  } catch {
    return 'Invalid'
  }
}

function getNairobiTimestamp() {
  return new Date().toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }) + ' EAT'
}

function getFilenameTimestamp() {
  const now = new Date()
  return now.toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).replace(/[/,:\s]/g, '-')
}


// ─── Main export ──────────────────────────────────────────────────────────────
export function exportPatrolReport(scans, meta = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  
  const generatedBy = meta.generatedBy || 'PatrolScan Admin'
  const dateRange = meta.dateRange || 'All time'
  
  // Calculate statistics
  const total = scans.length
  const passed = scans.filter(s => s.result === 'passed').length
  const failed = total - passed
  const passRate = total > 0 ? Math.round((passed / total) * 100) : 0
  
  // Per-guard statistics
  const guardStats = {}
  scans.forEach(s => {
    const guard = s.guardName || 'Unknown'
    if (!guardStats[guard]) {
      guardStats[guard] = { total: 0, passed: 0, failed: 0, firstScan: null, lastScan: null }
    }
    guardStats[guard].total++
    if (s.result === 'passed') guardStats[guard].passed++
    else guardStats[guard].failed++
    
    const scanTime = s.scannedAt
    if (!guardStats[guard].firstScan || scanTime < guardStats[guard].firstScan) {
      guardStats[guard].firstScan = scanTime
    }
    if (!guardStats[guard].lastScan || scanTime > guardStats[guard].lastScan) {
      guardStats[guard].lastScan = scanTime
    }
  })
  
  // Per-checkpoint statistics
  const checkpointStats = {}
  scans.forEach(s => {
    const checkpoint = s.checkpointName || 'Unknown'
    if (!checkpointStats[checkpoint]) {
      checkpointStats[checkpoint] = { total: 0, passed: 0, failed: 0 }
    }
    checkpointStats[checkpoint].total++
    if (s.result === 'passed') checkpointStats[checkpoint].passed++
    else checkpointStats[checkpoint].failed++
  })
  
  let y = 20
  
  // ═══ HEADER ═══
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...BLACK)
  doc.text('Patrol Logs Report', 14, y)
  
  // PatrolScan logo/brand on the right
  doc.setFontSize(16)
  doc.setTextColor(...ACCENT)
  doc.text('PatrolScan', pageWidth - 14, y, { align: 'right' })
  
  y += 7
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...GRAY)
  doc.text(`${dateRange}`, 14, y)
  
  y += 5
  const generatedText = `Generated ${getNairobiTimestamp()}`
  doc.text(generatedText, pageWidth - 14, y, { align: 'right' })
  
  y += 1
  doc.text(`By ${generatedBy}`, pageWidth - 14, y + 4, { align: 'right' })
  
  // Red line separator
  y += 6
  doc.setDrawColor(...ACCENT)
  doc.setLineWidth(0.5)
  doc.line(14, y, pageWidth - 14, y)
  
  y += 8
  
  // ═══ SUMMARY ═══
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...BLACK)
  doc.text('Summary', 14, y)
  
  y += 6
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...BLACK)
  
  const summaryText = `${total} scans recorded: ${passed} passed, ${failed} failed. `
  doc.text(summaryText, 14, y)
  
  y += 5
  const complianceColor = passRate >= 85 ? BLACK : RED_TEXT
  doc.setTextColor(...complianceColor)
  const complianceText = `Compliance ${passRate}%, ${passRate >= 85 ? 'meeting' : 'below'} the 85% target.`
  doc.text(complianceText, 14, y)
  doc.setTextColor(...BLACK)
  
  y += 10
  
  // ═══ GUARD PERFORMANCE TABLE ═══
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('Guard performance', 14, y)
  y += 2
  
  const guardRows = Object.entries(guardStats).map(([name, stats]) => {
    const rate = Math.round((stats.passed / stats.total) * 100)
    return [
      name,
      stats.total.toString(),
      stats.passed.toString(),
      stats.failed.toString(),
      `${rate}%`,
      formatNairobiTime(stats.firstScan),
      formatNairobiTime(stats.lastScan)
    ]
  })
  
  autoTable(doc, {
    startY: y + 3,
    head: [['Guard', 'Scans', 'Passed', 'Failed', 'Pass rate', 'First scan', 'Last scan']],
    body: guardRows.length > 0 ? guardRows : [['No data', '', '', '', '', '', '']],
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 9,
      cellPadding: 2,
      lineColor: LIGHT_GRAY,
      lineWidth: 0.1
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: BLACK,
      fontStyle: 'bold',
      lineColor: BLACK,
      lineWidth: 0.3
    },
    bodyStyles: {
      textColor: BLACK
    },
    columnStyles: {
      0: { fontStyle: 'bold' }
    },
    theme: 'plain'
  })
  
  y = doc.lastAutoTable.finalY + 10
  
  // ═══ CHECKPOINTS TABLE ═══
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('Checkpoints', 14, y)
  y += 2
  
  const checkpointRows = Object.entries(checkpointStats).map(([name, stats]) => {
    const rate = Math.round((stats.passed / stats.total) * 100)
    return [
      name,
      stats.total.toString(),
      stats.passed.toString(),
      stats.failed.toString(),
      `${rate}%`
    ]
  })
  
  autoTable(doc, {
    startY: y + 3,
    head: [['Checkpoint', 'Scans', 'Passed', 'Failed', 'Pass rate']],
    body: checkpointRows.length > 0 ? checkpointRows : [['No data', '', '', '', '']],
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 9,
      cellPadding: 2,
      lineColor: LIGHT_GRAY,
      lineWidth: 0.1
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: BLACK,
      fontStyle: 'bold',
      lineColor: BLACK,
      lineWidth: 0.3
    },
    bodyStyles: {
      textColor: BLACK
    },
    columnStyles: {
      0: { fontStyle: 'bold' }
    },
    theme: 'plain'
  })
  
  y = doc.lastAutoTable.finalY + 10
  
  // ═══ DETAILED SCAN LOG ═══
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('Detailed scan log', 14, y)
  y += 2
  
  const scanRows = scans.map(s => {
    const dateTime = s.scannedAt ? formatNairobiDateTime(s.scannedAt) : 'Not recorded'
    const guard = s.guardName || 'Unknown'
    const checkpoint = s.checkpointName || 'Unknown'
    const result = s.result === 'passed' ? 'Passed' : 'Failed'
    const reason = s.failureReason || s.resultDetails?.reason || ''
    const gps = s.resultDetails?.gpsAccuracy ? `${s.resultDetails.gpsAccuracy.toFixed(0)}m` : 'Not recorded'
    
    return [dateTime, guard, checkpoint, result, reason, gps]
  })
  
  autoTable(doc, {
    startY: y + 3,
    head: [['Date and time', 'Guard', 'Checkpoint', 'Result', 'Reason', 'GPS']],
    body: scanRows.length > 0 ? scanRows : [['No scans recorded', '', '', '', '', '']],
    margin: { left: 14, right: 14, bottom: 25 },
    styles: {
      fontSize: 9,
      cellPadding: 2,
      lineColor: LIGHT_GRAY,
      lineWidth: 0.1,
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: BLACK,
      fontStyle: 'bold',
      lineColor: BLACK,
      lineWidth: 0.3
    },
    bodyStyles: {
      textColor: BLACK
    },
    columnStyles: {
      3: { fontStyle: 'bold' }
    },
    didParseCell(data) {
      // Color the Result column
      if (data.section === 'body' && data.column.index === 3) {
        if (data.cell.raw === 'Failed') {
          data.cell.styles.textColor = RED_TEXT
        }
      }
    },
    didDrawPage(data) {
      // Add header to continuation pages
      if (data.pageNumber > 1) {
        doc.setFontSize(18)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(...BLACK)
        doc.text('Patrol Logs Report', 14, 20)
        
        doc.setFontSize(16)
        doc.setTextColor(...ACCENT)
        doc.text('PatrolScan', pageWidth - 14, 20, { align: 'right' })
      }
    },
    theme: 'plain',
    showHead: 'everyPage',
    rowPageBreak: 'avoid'
  })
  
  // ═══ FOOTER ON ALL PAGES ═══
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    
    // Signature lines on last page only
    if (i === totalPages) {
      const footerY = pageHeight - 20
      doc.setFontSize(9)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(...BLACK)
      
      doc.text('Reviewed by: ______________________ Signature: ______________________ Date: ____________', 14, footerY)
    }
    
    // Page number and confidential notice on all pages
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...GRAY)
    doc.text('PatrolScan | Confidential', 14, pageHeight - 10)
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 10, { align: 'right' })
  }
  
  // ═══ SAVE PDF ═══
  const filename = `PatrolScan-Report-${getFilenameTimestamp()}.pdf`
  doc.save(filename)
}


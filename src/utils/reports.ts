import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AuthUser, InspectionRecord } from '../types.ts';

function sanitizeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Guard against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function exportInspectionsCsv(records: InspectionRecord[], fileName = 'freshvision-report.csv'): void {
  const headers = [
    'Inspection ID',
    'Date & Time',
    'Image File',
    'Produce Name',
    'Category',
    'Freshness Result',
    'Confidence (%)',
    'Freshness Score (0-100)',
    'Estimated Shelf Life',
    'Low Confidence Flag',
    'Summary',
  ];

  const rows = records.map((r) => [
    r.id,
    formatDateShort(r.createdAt),
    r.fileName,
    r.produceType,
    r.category,
    r.prediction,
    r.confidence.toFixed(1),
    r.freshnessScore,
    r.estimatedShelfLife,
    r.lowConfidenceWarning ? 'Yes' : 'No',
    r.summary,
  ]);

  const csvContent = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportInspectionsPdf(
  records: InspectionRecord[],
  user: AuthUser | null,
  filterLabel: string,
  fileName = 'freshvision-report.pdf'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const total = records.length;
  const freshCount = records.filter((r) => r.prediction === 'Fresh').length;
  const rottenCount = records.filter((r) => r.prediction === 'Rotten').length;
  const unknownCount = records.filter((r) => r.prediction === 'Unknown').length;
  const avgConfidence =
    total > 0 ? records.reduce((acc, r) => acc + r.confidence, 0) / total : 0;
  const freshnessRate =
    freshCount + rottenCount > 0 ? (freshCount / (freshCount + rottenCount)) * 100 : 0;

  // Header band
  doc.setFillColor(14, 61, 34); // #0E3D22
  doc.rect(0, 0, pageWidth, 84, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('FreshVision AI', 40, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(220, 252, 231);
  doc.text('Fruit & Vegetable Freshness Inspection Report', 40, 56);

  doc.setFontSize(9);
  doc.setTextColor(200, 230, 210);
  doc.text(
    `Generated ${new Date().toLocaleString()}${user ? `  |  Account: ${user.name}` : '  |  Session Export'}`,
    40,
    72
  );

  // Filter label
  doc.setTextColor(77, 94, 82);
  doc.setFontSize(9.5);
  doc.text(`Scope: ${filterLabel}`, 40, 108);

  // Summary metrics bar
  const kpis = [
    { label: 'Total Inspections', value: String(total) },
    { label: 'Fresh Items', value: String(freshCount) },
    { label: 'Rotten Items', value: String(rottenCount) },
    { label: 'Unknown / Flagged', value: String(unknownCount) },
    { label: 'Freshness Rate', value: `${freshnessRate.toFixed(1)}%` },
    { label: 'Avg Confidence', value: `${avgConfidence.toFixed(1)}%` },
  ];

  const boxWidth = (pageWidth - 80 - 25) / 6;
  kpis.forEach((kpi, index) => {
    const x = 40 + index * (boxWidth + 5);
    doc.setFillColor(246, 248, 246);
    doc.setDrawColor(221, 228, 222);
    doc.roundedRect(x, 120, boxWidth, 46, 4, 4, 'FD');
    doc.setTextColor(17, 26, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(kpi.value, x + 8, 141);
    doc.setTextColor(111, 128, 116);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(kpi.label, x + 8, 156);
  });

  // Table
  const tableRows = records.map((r) => [
    formatDateShort(r.createdAt),
    r.produceType,
    r.fileName,
    r.prediction,
    `${r.confidence.toFixed(1)}%`,
    r.estimatedShelfLife,
  ]);

  autoTable(doc, {
    startY: 184,
    head: [['Date & Time', 'Produce', 'Image File', 'Result', 'Confidence', 'Shelf Life']],
    body: tableRows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [17, 26, 20],
      lineColor: [221, 228, 222],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [21, 128, 61],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 248],
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const val = String(data.cell.raw);
        if (val === 'Fresh') {
          data.cell.styles.textColor = [21, 128, 61];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Rotten') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 40, right: 40, bottom: 48 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 134, 124);
    doc.text(
      `FreshVision AI  ·  Page ${i} of ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 24,
      { align: 'center' }
    );
  }

  doc.save(fileName);
}

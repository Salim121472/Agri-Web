import PDFDocument from 'pdfkit';
import writeExcelFile, { type Row } from 'write-excel-file/node';

import { localIsoDate, localTime } from '../payments/payments.dates';
import { formatReportAmount, type ReportColumn, type ReportRow } from './report-definitions';
import type { Report } from './reports.service';

/*
 * Module 17 — turns a report into an Excel (.xlsx) or PDF file.
 * Both files show the shop name, the filters used, the summary cards and the rows on the screen.
 */

const GREEN = '#1E5A3B';
const LIGHT_GREEN = '#ECF3ED';
const BORDER = '#DCE4DC';
const GREY = '#667368';
const RED = '#BB3934';

/** The filters typed on the screen, printed under the title. */
export type ExportFilters = { category?: string; search?: string };

const displayDate = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');

function periodText(report: Report) {
  if (report.dateMode === 'none') return `As of ${displayDate(localIsoDate(new Date()))}`;
  if (!report.from && !report.to) return `${report.dateFieldLabel}: all dates`;
  if (!report.to) return `${report.dateFieldLabel}: from ${displayDate(report.from ?? '')}`;
  if (!report.from) return `${report.dateFieldLabel}: until ${displayDate(report.to)}`;
  return `${report.dateFieldLabel}: ${displayDate(report.from)} to ${displayDate(report.to)}`;
}

/** "Sale date: 01/12/2026 to 31/12/2026 | Payment method: Cash | Search: ali" */
function filterText(report: Report, filters: ExportFilters) {
  return [
    periodText(report),
    ...(filters.category ? [`${report.categoryLabel}: ${filters.category}`] : []),
    ...(filters.search ? [`Search: ${filters.search}`] : []),
  ].join(' | ');
}

function generatedText() {
  const now = new Date();
  return `Generated ${displayDate(localIsoDate(now))} ${localTime(now)}`;
}

// ─── Excel ───────────────────────────────────────────────────────────────────

/** Column widths in characters. */
const EXCEL_WIDTHS: Record<keyof ReportRow, number> = {
  id: 36, date: 13, reference: 26, subject: 34, category: 22, quantity: 12, amount: 20, cost: 22, expenses: 18, status: 14,
};

/** Real numbers and dates, so the accountant can sort, filter and add them up. */
function excelCell(column: ReportColumn, row: ReportRow) {
  const value = row[column.key];
  if (value === undefined || value === '') return { type: String, value: '—' };
  if (column.type === 'date') return { type: Date, value: new Date(`${value}T00:00:00.000Z`), format: 'dd/mm/yyyy', align: 'left' as const };
  if (column.type === 'money') return { type: Number, value: Number(value), format: '#,##0.00' };
  if (column.type === 'number') return { type: Number, value: Number(value), format: '#,##0' };
  // "@" = text: a name that starts with "=" is never run as a formula.
  return { type: String, value: String(value), format: '@' };
}

export async function reportToExcel(report: Report, shopName: string, filters: ExportFilters): Promise<Buffer> {
  const text = (value: string, style: object = {}) => ({ type: String, value, format: '@', ...style });

  const top = [
    [text(shopName, { fontWeight: 'bold', fontSize: 14, textColor: GREEN })],
    [text(report.title, { fontWeight: 'bold', fontSize: 12 })],
    [text(filterText(report, filters), { textColor: GREY })],
    [text(generatedText(), { textColor: GREY })],
    [],
    ...report.summary.map((card) => [text(card.label), text(card.value, { fontWeight: 'bold' })]),
    [],
  ];
  const header = report.columns.map((column) =>
    text(column.label, {
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      backgroundColor: GREEN,
      align: column.type === 'number' || column.type === 'money' ? 'right' : 'left',
    }),
  );
  const data: Row[] = [...top, header, ...report.rows.map((row) => report.columns.map((column) => excelCell(column, row)))];

  return writeExcelFile(data, {
    sheet: report.title,
    // The first column also holds the summary labels.
    columns: report.columns.map((column, index) => ({ width: Math.max(EXCEL_WIDTHS[column.key], index === 0 ? 24 : 0) })),
    orientation: 'landscape',
    stickyRowsCount: top.length + 1,
  }).toBuffer();
}

// ─── PDF ─────────────────────────────────────────────────────────────────────

/** Relative column widths. */
const PDF_WEIGHTS: Record<keyof ReportRow, number> = {
  id: 1, date: 1.1, reference: 1.9, subject: 2.4, category: 1.6, quantity: 0.9, amount: 1.5, cost: 1.6, expenses: 1.4, status: 1.2,
};

/** Characters the built-in PDF font can draw. */
const PDF_CHARACTERS = /[^\n\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/gu;

/** The built-in PDF font has Latin letters only: other letters (e.g. Urdu) are printed as "?". */
const pdfText = (value: string) => value.replace(/\u2212/g, '-').replace(PDF_CHARACTERS, '?');

function pdfCell(column: ReportColumn, row: ReportRow) {
  const value = row[column.key];
  if (value === undefined || value === '') return '—';
  if (column.type === 'date') return displayDate(String(value));
  if (column.type === 'money') return formatReportAmount(Number(value));
  if (column.type === 'number') return Number(value).toLocaleString('en-PK');
  return pdfText(String(value));
}

export function reportToPdf(report: Report, shopName: string, filters: ExportFilters): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const margin = 36;
    const padding = 5;
    const doc = new PDFDocument({
      size: 'A4',
      layout: report.columns.length > 5 ? 'landscape' : 'portrait',
      margin,
      // Pages are kept until the end, so "Page 1 of 3" can be written on each one.
      bufferPages: true,
      info: { Title: pdfText(report.title), Author: pdfText(shopName) },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const width = doc.page.width - margin * 2;
    const bottom = doc.page.height - margin - 16;

    // Title.
    doc.font('Helvetica-Bold').fontSize(16).fillColor(GREEN).text(pdfText(shopName), { width });
    doc.fontSize(13).fillColor('#192B20').text(report.title, { width });
    doc.font('Helvetica').fontSize(9).fillColor(GREY);
    doc.text(pdfText(filterText(report, filters)), { width }).text(generatedText(), { width });
    doc.moveDown(0.8);

    // Summary cards, side by side.
    const cardWidth = (width - 10 * (report.summary.length - 1)) / report.summary.length;
    const cardTop = doc.y;
    report.summary.forEach((card, index) => {
      const x = margin + index * (cardWidth + 10);
      doc.roundedRect(x, cardTop, cardWidth, 44, 4).lineWidth(0.7).strokeColor(BORDER).stroke();
      const line = { width: cardWidth - 16, height: 14, ellipsis: true };
      doc.font('Helvetica').fontSize(8).fillColor(GREY).text(pdfText(card.label), x + 8, cardTop + 8, line);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#192B20').text(pdfText(card.value), x + 8, cardTop + 22, line);
    });
    let y = cardTop + 58;

    // Table.
    const weights = report.columns.map((column) => PDF_WEIGHTS[column.key]);
    const unit = width / weights.reduce((total, weight) => total + weight, 0);
    const widths = weights.map((weight) => weight * unit);

    const drawRow = (cells: string[], kind: 'header' | 'row', shaded = false) => {
      doc.font(kind === 'header' ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
      const height =
        Math.max(...cells.map((cell, index) => doc.heightOfString(cell, { width: widths[index] - padding * 2 }))) + padding * 2;

      // A row is never cut in two: a full page starts a new one, with the headings again.
      if (kind === 'row' && y + height > bottom) {
        doc.addPage();
        y = margin;
        drawRow(headings, 'header');
        doc.font('Helvetica').fontSize(8.5);
      }

      if (kind === 'header') doc.rect(margin, y, width, height).fill(GREEN);
      else if (shaded) doc.rect(margin, y, width, height).fill(LIGHT_GREEN);

      let x = margin;
      cells.forEach((cell, index) => {
        const right = ['number', 'money'].includes(report.columns[index].type);
        const color = kind === 'header' ? '#FFFFFF' : right && cell.includes('-') ? RED : '#25382A';
        doc.fillColor(color).text(cell, x + padding, y + padding, { width: widths[index] - padding * 2, align: right ? 'right' : 'left' });
        x += widths[index];
      });
      y += height;
    };

    const headings = report.columns.map((column) => pdfText(column.label));
    drawRow(headings, 'header');
    report.rows.forEach((row, index) => drawRow(report.columns.map((column) => pdfCell(column, row)), 'row', index % 2 === 1));
    if (report.rows.length === 0) {
      doc.font('Helvetica').fontSize(9).fillColor(GREY).text('No records match the selected filters.', margin, y + 14, { width, align: 'center' });
    }

    // Page numbers.
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page += 1) {
      doc.switchToPage(page);
      // Without this, writing inside the bottom margin would add an empty page.
      doc.page.margins.bottom = 0;
      doc.font('Helvetica').fontSize(8).fillColor(GREY);
      doc.text(`Page ${page + 1} of ${pages.count}`, margin, doc.page.height - margin, { width, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}
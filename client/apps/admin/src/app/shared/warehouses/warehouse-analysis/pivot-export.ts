// app/shared/warehouses/warehouse-analysis/pivot-export.ts
// CSV / Excel downloads of exactly the pivot rows and columns on screen.
import { fmtMeasureVal, type GroupByKey, type HierPivotResult, type Measure } from '../warehouse-analysis-helpers';
import { pivotExportGrid, type PivotLayout } from './pivot-layout';

function download(content: BlobPart, type: string, ext: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pivot-${new Date().toISOString().slice(0, 10)}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Leading = + - @ would be run as a formula by spreadsheet apps. */
const guard = (s: string) => (/^[=+\-@]/.test(s.trimStart()) ? `'${s}` : s);

export function pivotCsv(
  p: HierPivotResult,
  rowDims: GroupByKey[],
  layout: PivotLayout,
  measure: Measure,
): string {
  const { header, body } = pivotExportGrid(p, rowDims, layout);
  const esc = (s: string) => `"${guard(s).replace(/"/g, '""')}"`;
  const lines = [header.map(esc).join(',')];
  body.forEach((r) =>
    lines.push([esc(r.label), ...r.values.map((v) => esc(fmtMeasureVal(v, measure)))].join(',')),
  );
  return lines.join('\r\n');
}

export function exportPivotCSV(
  p: HierPivotResult,
  rowDims: GroupByKey[],
  layout: PivotLayout,
  measure: Measure,
) {
  download('﻿' + pivotCsv(p, rowDims, layout, measure), 'text/csv;charset=utf-8;', 'csv');
}

export function exportPivotExcel(p: HierPivotResult, rowDims: GroupByKey[], layout: PivotLayout) {
  const { header, body } = pivotExportGrid(p, rowDims, layout);
  const x = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const style = (bold: boolean) => (bold ? ' ss:StyleID="bold"' : '');
  const str = (v: string, bold = false) =>
    `<Cell${style(bold)}><Data ss:Type="String">${x(guard(v))}</Data></Cell>`;
  const num = (v: number, bold = false) =>
    `<Cell${style(bold)}><Data ss:Type="Number">${Number.isFinite(v) ? v.toFixed(2) : 0}</Data></Cell>`;
  const rows = [
    `<Row>${header.map((h) => str(h, true)).join('')}</Row>`,
    ...body.map(
      (r) => `<Row>${str(r.label, r.bold)}${r.values.map((v) => num(v, r.bold)).join('')}</Row>`,
    ),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="bold"><Font ss:Bold="1"/></Style>
  </Styles>
  <Worksheet ss:Name="Pivot">
    <Table>${rows.join('')}</Table>
  </Worksheet>
</Workbook>`;
  download(xml, 'application/vnd.ms-excel;charset=utf-8;', 'xls');
}

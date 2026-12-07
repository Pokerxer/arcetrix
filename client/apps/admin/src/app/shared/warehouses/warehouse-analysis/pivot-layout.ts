// app/shared/warehouses/warehouse-analysis/pivot-layout.ts
//
// Pure layout for the stock-analysis pivot: which rows and columns are
// visible for the current expand state. The on-screen table and both exports
// (CSV, Excel) read this one model, so what is exported is what is shown.
//
// Shape (Odoo-style):
//   - rows nest to any depth (one level per row dimension); a row is
//     expandable while a deeper row dimension exists;
//   - columns nest two levels; an expanded column shows its children followed
//     by its own subtotal; one grand "Total" column closes the table;
//   - a single Total row closes the table.
import type {
  GroupByKey,
  HierPivotResult,
} from '../warehouse-analysis-helpers';
import { ALL_GROUP_ITEMS } from '../warehouse-analysis-helpers';

export const pathId = (path: string[]) => path.join('\u0000');

export const pivotLabel = (p: HierPivotResult | null, key: string): string =>
  p?.keyLabels?.[key] ?? key;

export const dimLabel = (d: GroupByKey) =>
  ALL_GROUP_ITEMS.find((g) => g.key === d)?.label ?? d;

export interface PivotRowNode {
  path: string[];
  label: string;
  depth: number;
  expandable: boolean;
  expanded: boolean;
}

export interface PivotLeafCol {
  /** [] is the grand Total column. */
  path: string[];
  label: string;
  /** Subtotal of an expanded parent, or the grand total. */
  isTotal: boolean;
}

export interface PivotHeaderCell {
  path: string[];
  label: string;
  colSpan: number;
  /** 2 when this header has no second-level row (collapsed or a total). */
  rowSpan: number;
  expandable: boolean;
  expanded: boolean;
  isTotal: boolean;
}

export interface PivotLayout {
  rows: PivotRowNode[];
  leaves: PivotLeafCol[];
  /** Header rows: one when no column is expanded, otherwise two. */
  header: PivotHeaderCell[][];
}

export function buildPivotRows(
  p: HierPivotResult,
  rowDims: GroupByKey[],
  expandedRows: Set<string>,
  topKeys: string[] = p.rowVals0
): PivotRowNode[] {
  const out: PivotRowNode[] = [];
  const visit = (path: string[]) => {
    const depth = path.length - 1;
    const expandable =
      path.length < rowDims.length && p.rowChildren(path).length > 0;
    const expanded = expandable && expandedRows.has(pathId(path));
    out.push({
      path,
      label: pivotLabel(p, path[depth]),
      depth,
      expandable,
      expanded,
    });
    if (expanded) p.rowChildren(path).forEach((k) => visit([...path, k]));
  };
  topKeys.forEach((k) => visit([k]));
  return out;
}

export function buildPivotLayout(
  p: HierPivotResult,
  rowDims: GroupByKey[],
  colDims: GroupByKey[],
  expandedRows: Set<string>,
  expandedCols: Set<string>,
  topRowKeys: string[] = p.rowVals0
): PivotLayout {
  const leaves: PivotLeafCol[] = [];
  const top: PivotHeaderCell[] = [];
  const second: PivotHeaderCell[] = [];
  const canExpand = colDims.length >= 2;
  const anyExpanded =
    canExpand && p.colVals0.some((ck) => expandedCols.has(pathId([ck])));

  p.colVals0.forEach((ck) => {
    const children = canExpand ? p.colChildren([ck]) : [];
    const expandable = children.length > 0;
    const expanded = expandable && expandedCols.has(pathId([ck]));
    const label = pivotLabel(p, ck);
    if (expanded) {
      children.forEach((sk) => {
        leaves.push({
          path: [ck, sk],
          label: `${label} › ${pivotLabel(p, sk)}`,
          isTotal: false,
        });
        second.push({
          path: [ck, sk],
          label: pivotLabel(p, sk),
          colSpan: 1,
          rowSpan: 1,
          expandable: false,
          expanded: false,
          isTotal: false,
        });
      });
      leaves.push({ path: [ck], label: `${label} total`, isTotal: true });
      second.push({
        path: [ck],
        label: 'Total',
        colSpan: 1,
        rowSpan: 1,
        expandable: false,
        expanded: false,
        isTotal: true,
      });
    } else {
      leaves.push({ path: [ck], label, isTotal: false });
    }
    top.push({
      path: [ck],
      label,
      colSpan: expanded ? children.length + 1 : 1,
      rowSpan: anyExpanded && !expanded ? 2 : 1,
      expandable,
      expanded,
      isTotal: false,
    });
  });

  leaves.push({ path: [], label: 'Total', isTotal: true });
  top.push({
    path: [],
    label: 'Total',
    colSpan: 1,
    rowSpan: anyExpanded ? 2 : 1,
    expandable: false,
    expanded: false,
    isTotal: true,
  });

  return {
    rows: buildPivotRows(p, rowDims, expandedRows, topRowKeys),
    leaves,
    header: anyExpanded ? [top, second] : [top],
  };
}

/** Every row path that can be expanded (for "Expand all"). */
export function allExpandableRowIds(
  p: HierPivotResult,
  rowDims: GroupByKey[]
): Set<string> {
  const ids = new Set<string>();
  const visit = (path: string[]) => {
    if (path.length >= rowDims.length) return;
    const kids = p.rowChildren(path);
    if (kids.length === 0) return;
    ids.add(pathId(path));
    kids.forEach((k) => visit([...path, k]));
  };
  p.rowVals0.forEach((k) => visit([k]));
  return ids;
}

/**
 * Plain table for export: header labels, then one line per visible row
 * (indented by depth), then the Total row. Values are raw numbers.
 */
export function pivotExportGrid(
  p: HierPivotResult,
  rowDims: GroupByKey[],
  layout: PivotLayout
): {
  header: string[];
  body: { label: string; values: number[]; bold: boolean }[];
} {
  const header = [
    rowDims.map(dimLabel).join(' › '),
    ...layout.leaves.map((c) => c.label),
  ];
  const body = layout.rows.map((r) => ({
    label: `${'  '.repeat(r.depth)}${r.label}`,
    values: layout.leaves.map((c) => p.getValue(r.path, c.path)),
    bold: false,
  }));
  body.push({
    label: 'Total',
    values: layout.leaves.map((c) => p.getValue([], c.path)),
    bold: true,
  });
  return { header, body };
}

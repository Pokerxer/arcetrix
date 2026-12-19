const columns = [
  ['Warehouse', 'warehouseName'],
  ['SKU', 'sku'],
  ['Product', 'productName'],
  ['Size', 'sizeName'],
  ['On hand', 'currentQuantity'],
  ['Reserved', 'reservedQuantity'],
];

function quantityReport(rows) {
  return rows.map(({ _id, warehouseId, subProductId, sizeId, colorName, colorHexCode, optionName, platformName, ...row }) => ({
    _id, warehouseId, subProductId, sizeId, colorName, colorHexCode, optionName,
    ...Object.fromEntries(columns.map(([, key]) => [key, row[key]])),
    // Catalogue name behind a tenant label: searchable, not a CSV column (2026-12-19).
    ...(platformName ? { platformName } : {}),
  }));
}

function csvCell(value) {
  if (typeof value === 'number') return String(value);
  const text = String(value ?? '');
  const safeText = /^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function quantityReportCsv(rows) {
  const header = columns.map(([label]) => csvCell(label)).join(',');
  return [header, ...rows.map(row => columns.map(([, key]) => csvCell(row[key])).join(','))].join('\r\n') + '\r\n';
}

function scopedMovement({ quantityBefore, quantityAfter, sourceWarehouse, destinationWarehouse, ...row }, warehouseIds) {
  if (warehouseIds.has(String(sourceWarehouse?._id ?? sourceWarehouse))) row.sourceWarehouse = sourceWarehouse;
  if (warehouseIds.has(String(destinationWarehouse?._id ?? destinationWarehouse))) row.destinationWarehouse = destinationWarehouse;
  return row;
}

module.exports = { quantityReport, quantityReportCsv, scopedMovement };

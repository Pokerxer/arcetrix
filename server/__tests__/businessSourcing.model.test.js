'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const Sourcing = require('../models/businessSourcing');

const oid = () => new Types.ObjectId();

function line(overrides = {}, offerOverrides = {}) {
  const document = new Sourcing({ request: oid(), organization: oid(), itemId: oid(), updatedBy: oid() });
  document.set({
    status: 'available', proposedUnitPrice: 245400, sellingMarkupPercent: null, manualUnitCost: null,
    packSizeOverride: 6, manualPackSize: 6, discountPercent: 0, packagingCost: 0, handlingCost: 0,
    processingCost: 0, minimumMarginPercent: 0, notes: '',
    quotes: [{
      tenantId: oid(), subProductId: oid(), sizeId: oid(), warehouseId: oid(), productId: oid(),
      marketplaceAutomatic: true, availableQuantity: 100, allocatedQuantity: 2, unitCost: 36994.1,
      verifiedAt: new Date(),
    }],
    ...overrides,
    ...(offerOverrides.quotes && { quotes: offerOverrides.quotes }),
  });
  return document;
}

test('sourcing line accepts explicit null overrides sent by the workspace editor', async () => {
  // The sourcing editor sends null to clear packSizeOverride/manualPackSize —
  // e.g. right after choosing a marketplace vendor. Custom validators run on
  // null, so a strict integer check rejected every marketplace line save.
  await line({ packSizeOverride: null }).validate();
  await line({ manualPackSize: null }).validate();
  await line({ sellingMarkupPercent: null, manualUnitCost: null }).validate();
  await line({ packSizeOverride: null, manualPackSize: null }, { quotes: [{
    tenantId: oid(), subProductId: oid(), sizeId: oid(), warehouseId: oid(), marketplaceAutomatic: true,
    availableQuantity: 100, allocatedQuantity: 2, unitCost: 36994.1, verifiedAt: new Date(),
  }] }).validate();
});

test('sourcing line still rejects fractional quantities and bad overrides', async () => {
  await assert.rejects(line({}, { quotes: [{
    tenantId: oid(), subProductId: oid(), sizeId: oid(), warehouseId: oid(), marketplaceAutomatic: true,
    availableQuantity: 10.5, allocatedQuantity: 2, unitCost: 36994.1,
  }] }).validate(), /availableQuantity/);
  await assert.rejects(line({ packSizeOverride: 6.5 }).validate(), /packSizeOverride/);
  await assert.rejects(line({ manualPackSize: 0 }).validate(), /manualPackSize/);
  await assert.rejects(line({}, { quotes: [{
    tenantId: oid(), subProductId: oid(), sizeId: oid(), warehouseId: oid(), marketplaceAutomatic: true,
    availableQuantity: 100, allocatedQuantity: 2.5, unitCost: 36994.1,
  }] }).validate(), /allocatedQuantity/);
});

// controllers/vendor.controller.js
const asyncHandler = require('express-async-handler');
const Vendor = require('../models/Vendor');
const { NotFoundError, ValidationError, ForbiddenError } = require('../utils/errors');
const { escapeRegex } = require('../utils/escapeRegex');

/**
 * Helper to get tenant ID
 */
const resolveTenantId = async (req) => {
  if (req.tenant?._id) return req.tenant._id;
  
  if (req.user?.tenant) {
    const userTenant = req.user.tenant;
    const tenantId = typeof userTenant === 'object' && userTenant._id ? userTenant._id : userTenant;
    return tenantId;
  }
  
  throw new ForbiddenError('Tenant context required');
};

// @desc    Create new vendor
// @route   POST /api/vendors
// @access  Private (Tenant admin)
const createVendor = asyncHandler(async (req, res) => {
  const { name, email, phone, address, contactPerson, bankDetails, paymentTerms, notes, isActive, taxId, website } = req.body;

  const tenantId = await resolveTenantId(req);

  // Check if vendor with same name already exists
  const existingVendor = await Vendor.findOne({ tenant: tenantId, name: { $regex: new RegExp(`^${name.trim()}$`, 'i') } });
  if (existingVendor) {
    throw new ValidationError('Vendor with this name already exists');
  }

  const vendor = await Vendor.create({
    tenant: tenantId,
    name: name.trim(),
    email: email?.trim() || null,
    phone: phone?.trim() || null,
    address: address || {},
    contactPerson: contactPerson || {},
    bankDetails: bankDetails || {},
    paymentTerms: paymentTerms || 'net_30',
    notes: notes || null,
    isActive: isActive !== undefined ? isActive : true,
    taxId: taxId?.trim() || null,
    website: website?.trim() || null,
  });

  res.status(201).json({
    success: true,
    data: vendor,
  });
});

// @desc    Search vendors
// @route   GET /api/vendors/search
// @access  Private (Tenant admin)
const searchVendors = asyncHandler(async (req, res) => {
  const { q = '', limit = 10, page } = req.query;
  const tenantId = await resolveTenantId(req);
  if (typeof q !== 'string' || q.length > 100) {
    throw new ValidationError('Vendor search must be 100 characters or less.');
  }
  const query = q.trim();
  const pageSize = Math.max(1, Math.min(50, parseInt(limit, 10) || 10));

  if (page !== undefined) {
    const pageNumber = Number(page);
    const offset = (pageNumber - 1) * pageSize;
    if (typeof page !== 'string' || !Number.isSafeInteger(pageNumber) ||
      pageNumber < 1 || !Number.isSafeInteger(offset)) {
      throw new ValidationError('Vendor search page must be a positive integer.');
    }
    const filter = { tenant: tenantId, isActive: true };
    if (query) {
      const fields = [
        'name', 'email', 'phone', 'contactPerson.name', 'contactPerson.email',
        'contactPerson.phone', 'address.city', 'address.state',
      ];
      filter.$and = query.split(/\s+/).map((term) => {
        const pattern = new RegExp(escapeRegex(term), 'i');
        return { $or: fields.map((field) => ({ [field]: { $regex: pattern } })) };
      });
    }
    const results = await Vendor.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip(offset)
      .limit(pageSize + 1)
      .select('name email phone paymentTerms contactPerson address.city address.state')
      .lean();
    return res.status(200).json({
      success: true,
      vendors: results.slice(0, pageSize),
      hasMore: results.length > pageSize,
    });
  }

  if (query.length < 2) {
    return res.status(200).json({
      success: true,
      vendors: [],
    });
  }

  const pattern = new RegExp(escapeRegex(query), 'i');
  const vendors = await Vendor.find({
    tenant: tenantId,
    isActive: true,
    $or: [
      { name: { $regex: pattern } },
      { email: { $regex: pattern } },
      { phone: { $regex: pattern } },
    ],
  })
    .limit(pageSize)
    .lean();

  res.status(200).json({
    success: true,
    vendors,
  });
});

// @desc    Get vendor by ID
// @route   GET /api/vendors/:id
// @access  Private (Tenant admin)
const getVendor = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tenantId = await resolveTenantId(req);

  const vendor = await Vendor.findOne({ _id: id, tenant: tenantId }).lean();

  if (!vendor) {
    throw new NotFoundError('Vendor not found');
  }

  res.status(200).json({
    success: true,
    data: vendor,
  });
});

// @desc    Get all active vendors
// @route   GET /api/vendors
// @access  Private (Tenant admin)
const getAllVendors = asyncHandler(async (req, res) => {
  const tenantId = await resolveTenantId(req);

  const vendors = await Vendor.find({ tenant: tenantId, isActive: true })
    .sort({ name: 1 })
    .lean();

  res.status(200).json({
    success: true,
    data: vendors,
  });
});

// @desc    Update vendor
// @route   PUT /api/vendors/:id
// @access  Private (Tenant admin)
const updateVendor = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tenantId = await resolveTenantId(req);

  let vendor = await Vendor.findOne({ _id: id, tenant: tenantId });

  if (!vendor) {
    throw new NotFoundError('Vendor not found');
  }

  const updates = {
    name: req.body.name,
    vendorType: req.body.vendorType,
    email: req.body.email,
    phone: req.body.phone,
    address: req.body.address,
    contactPerson: req.body.contactPerson,
    bankDetails: req.body.bankDetails,
    paymentTerms: req.body.paymentTerms,
    notes: req.body.notes,
    isActive: req.body.isActive,
    taxId: req.body.taxId,
    website: req.body.website,
  };

  // Remove undefined values
  Object.keys(updates).forEach((key) => {
    if (updates[key] === undefined) delete updates[key];
  });

  // Sync slug when name changes (findByIdAndUpdate bypasses pre-save)
  if (updates.name) {
    updates.slug = Vendor.generateSlug(updates.name);
  }

  vendor = await Vendor.findByIdAndUpdate(id, updates, { new: true });

  res.status(200).json({
    success: true,
    data: vendor,
  });
});

// @desc    Upload vendor photo
// @route   POST /api/vendors/:id/photo
// @access  Private (Tenant admin)
const uploadVendorPhoto = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tenantId = await resolveTenantId(req);

  const vendor = await Vendor.findOne({ _id: id, tenant: tenantId });
  if (!vendor) throw new NotFoundError('Vendor not found');
  if (!req.file) throw new ValidationError('No file uploaded');

  const cloudinaryService = require('../services/cloudinary.service');
  const result = await cloudinaryService.uploadImage(req.file.buffer, {
    folder: 'vendors',
    publicId: `vendor-${id}`,
  });

  vendor.photo = result.url;
  await vendor.save();

  res.status(200).json({ success: true, data: vendor.toObject() });
});

// @desc    Delete vendor
// @route   DELETE /api/vendors/:id
// @access  Private (Tenant admin)
const deleteVendor = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tenantId = await resolveTenantId(req);

  const vendor = await Vendor.findOne({ _id: id, tenant: tenantId });

  if (!vendor) {
    throw new NotFoundError('Vendor not found');
  }

  await Vendor.findByIdAndDelete(id);

  res.status(200).json({
    success: true,
    message: 'Vendor deleted successfully',
  });
});

module.exports = {
  createVendor,
  searchVendors,
  getVendor,
  getAllVendors,
  updateVendor,
  deleteVendor,
  uploadVendorPhoto,
};

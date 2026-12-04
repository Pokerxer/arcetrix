'use strict';

const { isValidObjectId, Types } = require('mongoose');
const multer = require('multer');
const Account = require('../models/BusinessAccount');
const { EDITABLE_STATUSES } = require('./businessAccountPolicy');
const { memberFilter, updateAccount } = require('./businessAccountDirectory');
const { NotFoundError, ValidationError } = require('../utils/errors');

const MAX_SIZE = 2 * 1024 * 1024;
const MAX_DOCUMENTS = 3;
const FORMATS = [
  { mime: 'application/pdf', extension: 'pdf', signature: Buffer.from('%PDF-') },
  { mime: 'image/png', extension: 'png', signature: Buffer.from('89504e470d0a1a0a', 'hex') },
  { mime: 'image/jpeg', extension: 'jpg', signature: Buffer.from('ffd8ff', 'hex') },
];
const uploadSingle = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: MAX_SIZE, fields: 0 } }).single('file');

function upload(req, res, next) {
  uploadSingle(req, res, error => next(error ? new ValidationError('Choose one PDF, JPEG, or PNG document up to 2 MB') : undefined));
}

async function addDocument(req) {
  const file = req.file;
  const format = file && FORMATS.find(({ mime, signature }) => file.mimetype === mime && file.buffer.subarray(0, signature.length).equals(signature));
  if (!format) throw new ValidationError('Choose a valid PDF, JPEG, or PNG document');
  const title = file.originalname.replace(/\.[^.]+$/, '').replace(/[^A-Z0-9 _-]/gi, '').trim().slice(0, 100);
  return updateAccount({
    ...memberFilter(req),
    status: { $in: EDITABLE_STATUSES },
    [`documents.${MAX_DOCUMENTS - 1}`]: { $exists: false },
  }, {
    $push: { documents: { name: `${title || 'Verification document'}.${format.extension}`, contentType: format.mime, size: file.size, data: file.buffer } },
  });
}

async function removeDocument(req) {
  const id = req.params.documentId;
  if (!isValidObjectId(id)) throw new NotFoundError('Verification document not found');
  return updateAccount({ ...memberFilter(req), status: { $in: EDITABLE_STATUSES }, 'documents._id': id }, {
    $pull: { documents: { _id: id } },
  });
}

async function sendDocument(req, res, filter) {
  const id = req.params.documentId;
  if (!isValidObjectId(id)) throw new NotFoundError('Verification document not found');
  // Limit the database response to the requested embedded document. Use the
  // Mongoose document so Buffer fields remain native Buffers for res.send().
  const account = await Account.findOne({ ...filter, 'documents._id': id })
    .schemaLevelProjections(false)
    .select({ documents: { $elemMatch: { _id: new Types.ObjectId(id) } } });
  const document = account?.documents[0];
  if (!document?.data) throw new NotFoundError('Verification document not found');
  res.attachment(document.name);
  res.set({ 'Content-Type': document.contentType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  res.send(document.data);
}

module.exports = { upload, addDocument, removeDocument, sendDocument };

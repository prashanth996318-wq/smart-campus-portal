const mongoose = require('mongoose');

const FEE_CATEGORIES = Object.freeze([
  'tuition',
  'hostel',
  'exam',
  'library',
  'transport',
  'other',
]);

const FEE_STATUSES = Object.freeze(['pending', 'partial', 'paid', 'overdue']);

const PAYMENT_METHODS = Object.freeze([
  'upi',
  'card',
  'bank_transfer',
  'cash',
  'cheque',
  'online',
]);

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const paymentTransactionSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      min: [0.01, 'Payment amount must be greater than zero'],
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'online',
    },
    referenceId: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [80, 'Reference ID cannot exceed 80 characters'],
      default: '',
    },
    note: {
      type: String,
      trim: true,
      maxlength: [240, 'Payment note cannot exceed 240 characters'],
      default: '',
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { _id: true }
);

const feeRecordSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student is required'],
    },
    title: {
      type: String,
      required: [true, 'Fee title is required'],
      trim: true,
      minlength: [2, 'Fee title must be at least 2 characters'],
      maxlength: [140, 'Fee title cannot exceed 140 characters'],
    },
    category: {
      type: String,
      enum: FEE_CATEGORIES,
      default: 'tuition',
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required'],
      min: [1, 'Semester must be at least 1'],
      max: [12, 'Semester cannot exceed 12'],
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [1, 'Total amount must be at least 1'],
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: [0, 'Paid amount cannot be negative'],
    },
    remainingBalance: {
      type: Number,
      default: 0,
      min: [0, 'Remaining balance cannot be negative'],
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    status: {
      type: String,
      enum: FEE_STATUSES,
      default: 'pending',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [400, 'Remarks cannot exceed 400 characters'],
      default: '',
    },
    transactions: {
      type: [paymentTransactionSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

feeRecordSchema.pre('validate', function syncFeeTotals(next) {
  this.totalAmount = round2(this.totalAmount || 0);
  this.paidAmount = round2(this.paidAmount || 0);

  if (this.paidAmount > this.totalAmount) {
    this.invalidate('paidAmount', 'Paid amount cannot exceed total amount');
    return next();
  }

  this.remainingBalance = round2(Math.max(0, this.totalAmount - this.paidAmount));

  if (this.remainingBalance === 0 && this.totalAmount > 0) {
    this.status = 'paid';
  } else if (this.dueDate && new Date(this.dueDate).getTime() < Date.now()) {
    this.status = 'overdue';
  } else if (this.paidAmount > 0) {
    this.status = 'partial';
  } else {
    this.status = 'pending';
  }

  return next();
});

feeRecordSchema.index({ student: 1, status: 1, dueDate: 1 });
feeRecordSchema.index({ category: 1, semester: 1 });
feeRecordSchema.index({ dueDate: 1, status: 1 });
feeRecordSchema.index({ 'transactions.paidAt': -1 });

feeRecordSchema.statics.CATEGORIES = FEE_CATEGORIES;
feeRecordSchema.statics.STATUSES = FEE_STATUSES;
feeRecordSchema.statics.PAYMENT_METHODS = PAYMENT_METHODS;
feeRecordSchema.statics.round2 = round2;

const FeeRecord = mongoose.model('FeeRecord', feeRecordSchema);

module.exports = FeeRecord;

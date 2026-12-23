const crypto = require('crypto');
const mongoose = require('mongoose');

const COMPLAINT_CATEGORIES = Object.freeze([
  'academic',
  'hostel',
  'facility',
  'fee',
  'it',
  'library',
  'transport',
  'other',
]);

const COMPLAINT_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent']);
const COMPLAINT_STATUSES = Object.freeze(['Pending', 'In Progress', 'Resolved', 'Rejected']);

const generateTicketNo = () => {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CMP-${year}-${suffix}`;
};

const timelineEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: [1000, 'Note cannot exceed 1000 characters'],
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const complaintSchema = new mongoose.Schema(
  {
    ticketNo: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      default: generateTicketNo,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['student', 'faculty', 'admin'],
      required: true,
    },
    category: {
      type: String,
      enum: COMPLAINT_CATEGORIES,
      required: [true, 'Complaint category is required'],
    },
    priority: {
      type: String,
      enum: COMPLAINT_PRIORITIES,
      default: 'medium',
    },
    subject: {
      type: String,
      required: [true, 'Complaint subject is required'],
      trim: true,
      minlength: [3, 'Subject must be at least 3 characters'],
      maxlength: [160, 'Subject cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Complaint description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'Pending',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: [1000, 'Resolution note cannot exceed 1000 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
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

complaintSchema.index({ submittedBy: 1, createdAt: -1 });
complaintSchema.index({ status: 1, priority: 1, createdAt: -1 });
complaintSchema.index({ category: 1, status: 1 });

complaintSchema.statics.CATEGORIES = COMPLAINT_CATEGORIES;
complaintSchema.statics.PRIORITIES = COMPLAINT_PRIORITIES;
complaintSchema.statics.STATUSES = COMPLAINT_STATUSES;

const Complaint = mongoose.model('Complaint', complaintSchema);

module.exports = Complaint;

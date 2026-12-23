const mongoose = require('mongoose');

const facultyProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    designation: {
      type: String,
      trim: true,
      maxlength: [80, 'Designation cannot exceed 80 characters'],
      default: 'Assistant Professor',
    },
    specialization: {
      type: String,
      trim: true,
      maxlength: [160, 'Specialization cannot exceed 160 characters'],
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
      default: '',
    },
    officeRoom: {
      type: String,
      trim: true,
      maxlength: [40, 'Office room cannot exceed 40 characters'],
      default: '',
    },
    joiningDate: {
      type: Date,
      default: Date.now,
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

facultyProfileSchema.index({ department: 1, designation: 1 });

const FacultyProfile = mongoose.model('FacultyProfile', facultyProfileSchema);

module.exports = FacultyProfile;

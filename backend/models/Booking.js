const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  bookingId: {
    type: String,
    unique: true,
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User is required for booking']
  },
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: [true, 'Event is required for booking']
  },
  tickets: [{
    type: {
      type: String,
      enum: ['regular', 'vip', 'student'],
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1']
    },
    price: {
      type: Number,
      required: true,
      min: [0, 'Price cannot be negative']
    }
  }],
  totalAmount: {
    type: Number,
    required: true,
    min: [0, 'Total amount cannot be negative']
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'refunded'],
    default: 'pending'
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['mpesa', 'card', 'cash'],
    default: 'mpesa'
  },
  paymentReference: {
    type: String,
    default: null
  },
  attendeeInfo: {
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      match: [/^(\+254|0)[17]\d{8}$/, 'Please enter a valid Kenyan phone number']
    }
  },
  specialRequests: {
    type: String,
    maxlength: [500, 'Special requests cannot exceed 500 characters']
  },
  qrCode: {
    type: String,
    default: null
  },
  checkedIn: {
    type: Boolean,
    default: false
  },
  checkedInAt: {
    type: Date,
    default: null
  },
  cancelledAt: {
    type: Date,
    default: null
  },
  cancellationReason: {
    type: String,
    maxlength: [200, 'Cancellation reason cannot exceed 200 characters']
  }
}, {
  timestamps: true
});

// Indexes for better query performance
bookingSchema.index({ bookingId: 1 });
bookingSchema.index({ user: 1 });
bookingSchema.index({ event: 1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ paymentStatus: 1 });
bookingSchema.index({ createdAt: -1 });

// Generate unique booking ID before saving
bookingSchema.pre('save', async function(next) {
  if (!this.bookingId) {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    this.bookingId = `BK${timestamp.slice(-6)}${random}`;
  }
  next();
});

// Virtual for total tickets
bookingSchema.virtual('totalTickets').get(function() {
  return this.tickets.reduce((total, ticket) => total + ticket.quantity, 0);
});

// Virtual for full attendee name
bookingSchema.virtual('attendeeFullName').get(function() {
  return `${this.attendeeInfo.firstName} ${this.attendeeInfo.lastName}`;
});

// Method to calculate total amount
bookingSchema.methods.calculateTotal = function() {
  return this.tickets.reduce((total, ticket) => {
    return total + (ticket.quantity * ticket.price);
  }, 0);
};

// Method to check if booking can be cancelled
bookingSchema.methods.canBeCancelled = function() {
  const now = new Date();
  const eventDate = new Date(this.event.date);
  const hoursDifference = (eventDate - now) / (1000 * 60 * 60);
  
  return this.status === 'confirmed' && hoursDifference > 24;
};

// Static method to find bookings by user
bookingSchema.statics.findByUser = function(userId) {
  return this.find({ user: userId })
    .populate('event', 'title date venue category')
    .sort({ createdAt: -1 });
};

// Static method to find bookings by event
bookingSchema.statics.findByEvent = function(eventId) {
  return this.find({ event: eventId })
    .populate('user', 'firstName lastName email phone')
    .sort({ createdAt: -1 });
};

// Static method to get booking statistics
bookingSchema.statics.getStats = function(startDate, endDate) {
  const matchStage = {};
  if (startDate && endDate) {
    matchStage.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  }

  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalAmount: { $sum: '$totalAmount' }
      }
    }
  ]);
};

module.exports = mongoose.model('Booking', bookingSchema);
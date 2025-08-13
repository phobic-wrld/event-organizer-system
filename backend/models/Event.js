const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Event title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Event description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  category: {
    type: String,
    required: [true, 'Event category is required'],
    enum: ['wedding', 'corporate', 'birthday', 'conference', 'concert', 'sports', 'other'],
    default: 'other'
  },
  date: {
    type: Date,
    required: [true, 'Event date is required'],
    validate: {
      validator: function(value) {
        return value > new Date();
      },
      message: 'Event date must be in the future'
    }
  },
  startTime: {
    type: String,
    required: [true, 'Start time is required'],
    match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please enter a valid time format (HH:MM)']
  },
  endTime: {
    type: String,
    required: [true, 'End time is required'],
    match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please enter a valid time format (HH:MM)']
  },
  venue: {
    name: {
      type: String,
      required: [true, 'Venue name is required'],
      trim: true
    },
    address: {
      type: String,
      required: [true, 'Venue address is required'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true
    },
    capacity: {
      type: Number,
      required: [true, 'Venue capacity is required'],
      min: [1, 'Capacity must be at least 1']
    }
  },
  pricing: {
    regular: {
      type: Number,
      required: [true, 'Regular ticket price is required'],
      min: [0, 'Price cannot be negative']
    },
    vip: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative']
    },
    student: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative']
    }
  },
  availableTickets: {
    regular: {
      type: Number,
      required: [true, 'Number of regular tickets is required'],
      min: [0, 'Available tickets cannot be negative']
    },
    vip: {
      type: Number,
      default: 0,
      min: [0, 'Available tickets cannot be negative']
    },
    student: {
      type: Number,
      default: 0,
      min: [0, 'Available tickets cannot be negative']
    }
  },
  images: [{
    type: String,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+\.(jpg|jpeg|png|gif)$/i.test(v);
      },
      message: 'Please provide a valid image URL'
    }
  }],
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Event organizer is required']
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'cancelled', 'completed'],
    default: 'draft'
  },
  featured: {
    type: Boolean,
    default: false
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  requirements: [{
    type: String,
    trim: true
  }],
  contactInfo: {
    email: {
      type: String,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    phone: {
      type: String,
      match: [/^(\+254|0)[17]\d{8}$/, 'Please enter a valid Kenyan phone number']
    }
  }
}, {
  timestamps: true
});

// Indexes for better query performance
eventSchema.index({ date: 1 });
eventSchema.index({ category: 1 });
eventSchema.index({ status: 1 });
eventSchema.index({ organizer: 1 });
eventSchema.index({ featured: -1 });
eventSchema.index({ 'venue.city': 1 });

// Virtual for total available tickets
eventSchema.virtual('totalAvailableTickets').get(function() {
  return this.availableTickets.regular + this.availableTickets.vip + this.availableTickets.student;
});

// Virtual for total capacity
eventSchema.virtual('totalCapacity').get(function() {
  return this.venue.capacity;
});

// Pre-save middleware to validate end time is after start time
eventSchema.pre('save', function(next) {
  const startTime = this.startTime.split(':');
  const endTime = this.endTime.split(':');
  
  const startMinutes = parseInt(startTime[0]) * 60 + parseInt(startTime[1]);
  const endMinutes = parseInt(endTime[0]) * 60 + parseInt(endTime[1]);
  
  if (endMinutes <= startMinutes) {
    return next(new Error('End time must be after start time'));
  }
  
  next();
});

// Static method to find upcoming events
eventSchema.statics.findUpcoming = function() {
  return this.find({
    date: { $gte: new Date() },
    status: 'published'
  }).sort({ date: 1 });
};

// Static method to find events by category
eventSchema.statics.findByCategory = function(category) {
  return this.find({
    category: category,
    status: 'published',
    date: { $gte: new Date() }
  }).sort({ date: 1 });
};

module.exports = mongoose.model('Event', eventSchema);
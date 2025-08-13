const express = require('express');
const { body, validationResult } = require('express-validator');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Validation middleware for event creation/update
const eventValidation = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be between 10 and 2000 characters'),
  body('category')
    .isIn(['wedding', 'corporate', 'birthday', 'conference', 'concert', 'sports', 'other'])
    .withMessage('Invalid category'),
  body('date')
    .isISO8601()
    .withMessage('Please provide a valid date')
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error('Event date must be in the future');
      }
      return true;
    }),
  body('startTime')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('Please provide a valid start time (HH:MM)'),
  body('endTime')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('Please provide a valid end time (HH:MM)'),
  body('venue.name')
    .trim()
    .notEmpty()
    .withMessage('Venue name is required'),
  body('venue.address')
    .trim()
    .notEmpty()
    .withMessage('Venue address is required'),
  body('venue.city')
    .trim()
    .notEmpty()
    .withMessage('City is required'),
  body('venue.capacity')
    .isInt({ min: 1 })
    .withMessage('Venue capacity must be at least 1'),
  body('pricing.regular')
    .isFloat({ min: 0 })
    .withMessage('Regular ticket price must be 0 or greater'),
  body('availableTickets.regular')
    .isInt({ min: 0 })
    .withMessage('Available regular tickets must be 0 or greater')
];

// @route   GET /api/events
// @desc    Get all events with filtering and pagination
// @access  Public
router.get('/', optionalAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;
    
    const {
      search,
      category,
      city,
      dateFrom,
      dateTo,
      priceMin,
      priceMax,
      status,
      featured,
      organizer
    } = req.query;

    // Build query
    let query = {};

    // Only show published events for public users
    if (!req.user || req.user.role === 'user') {
      query.status = 'published';
      query.date = { $gte: new Date() }; // Only future events
    }

    // Admin and employees can see all events
    if (req.user && (req.user.role === 'admin' || req.user.role === 'employee')) {
      if (status) {
        query.status = status;
      }
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    if (category) {
      query.category = category;
    }

    if (city) {
      query['venue.city'] = { $regex: city, $options: 'i' };
    }

    if (dateFrom || dateTo) {
      query.date = {};
      if (dateFrom) query.date.$gte = new Date(dateFrom);
      if (dateTo) query.date.$lte = new Date(dateTo);
    }

    if (priceMin || priceMax) {
      query['pricing.regular'] = {};
      if (priceMin) query['pricing.regular'].$gte = parseFloat(priceMin);
      if (priceMax) query['pricing.regular'].$lte = parseFloat(priceMax);
    }

    if (featured === 'true') {
      query.featured = true;
    }

    if (organizer) {
      query.organizer = organizer;
    }

    const events = await Event.find(query)
      .populate('organizer', 'firstName lastName email')
      .sort({ featured: -1, date: 1 })
      .skip(skip)
      .limit(limit);

    const total = await Event.countDocuments(query);

    res.json({
      success: true,
      data: {
        events,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching events'
    });
  }
});

// @route   GET /api/events/:id
// @desc    Get single event by ID
// @access  Public
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;

    let query = { _id: id };

    // Only show published events for public users
    if (!req.user || req.user.role === 'user') {
      query.status = 'published';
    }

    const event = await Event.findOne(query)
      .populate('organizer', 'firstName lastName email phone');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Get booking statistics for this event
    const bookingStats = await Booking.aggregate([
      { $match: { event: event._id } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalTickets: { $sum: { $sum: '$tickets.quantity' } }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        event,
        bookingStats
      }
    });
  } catch (error) {
    console.error('Get event error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching event'
    });
  }
});

// @route   POST /api/events
// @desc    Create new event
// @access  Private (Employee/Admin)
router.post('/', authenticate, authorize('employee', 'admin'), eventValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const eventData = {
      ...req.body,
      organizer: req.user._id
    };

    const event = new Event(eventData);
    await event.save();

    await event.populate('organizer', 'firstName lastName email');

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: {
        event
      }
    });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating event'
    });
  }
});

// @route   PUT /api/events/:id
// @desc    Update event
// @access  Private (Event organizer/Admin)
router.put('/:id', authenticate, eventValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const event = await Event.findById(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can update this event
    const canUpdate = req.user.role === 'admin' || 
                     event.organizer.toString() === req.user._id.toString();

    if (!canUpdate) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only update your own events.'
      });
    }

    // Update event
    Object.assign(event, req.body);
    await event.save();

    await event.populate('organizer', 'firstName lastName email');

    res.json({
      success: true,
      message: 'Event updated successfully',
      data: {
        event
      }
    });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating event'
    });
  }
});

// @route   DELETE /api/events/:id
// @desc    Delete event
// @access  Private (Event organizer/Admin)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const event = await Event.findById(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can delete this event
    const canDelete = req.user.role === 'admin' || 
                     event.organizer.toString() === req.user._id.toString();

    if (!canDelete) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only delete your own events.'
      });
    }

    // Check if there are confirmed bookings
    const confirmedBookings = await Booking.countDocuments({
      event: id,
      status: 'confirmed'
    });

    if (confirmedBookings > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete event with confirmed bookings. Cancel the event instead.'
      });
    }

    await Event.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Event deleted successfully'
    });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting event'
    });
  }
});

// @route   PATCH /api/events/:id/status
// @desc    Update event status
// @access  Private (Event organizer/Admin)
router.patch('/:id/status', 
  authenticate, 
  [
    body('status')
      .isIn(['draft', 'published', 'cancelled', 'completed'])
      .withMessage('Invalid status')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      const { id } = req.params;
      const { status } = req.body;

      const event = await Event.findById(id);

      if (!event) {
        return res.status(404).json({
          success: false,
          message: 'Event not found'
        });
      }

      // Check permissions
      const canUpdate = req.user.role === 'admin' || 
                       event.organizer.toString() === req.user._id.toString();

      if (!canUpdate) {
        return res.status(403).json({
          success: false,
          message: 'Access denied.'
        });
      }

      event.status = status;
      await event.save();

      res.json({
        success: true,
        message: `Event ${status} successfully`,
        data: {
          event
        }
      });
    } catch (error) {
      console.error('Update event status error:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating event status'
      });
    }
  }
);

// @route   PATCH /api/events/:id/featured
// @desc    Toggle event featured status (Admin only)
// @access  Private (Admin)
router.patch('/:id/featured', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const event = await Event.findById(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    event.featured = !event.featured;
    await event.save();

    res.json({
      success: true,
      message: `Event ${event.featured ? 'featured' : 'unfeatured'} successfully`,
      data: {
        event
      }
    });
  } catch (error) {
    console.error('Toggle featured error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating featured status'
    });
  }
});

// @route   GET /api/events/categories/list
// @desc    Get list of event categories
// @access  Public
router.get('/categories/list', (req, res) => {
  const categories = [
    { value: 'wedding', label: 'Wedding' },
    { value: 'corporate', label: 'Corporate' },
    { value: 'birthday', label: 'Birthday' },
    { value: 'conference', label: 'Conference' },
    { value: 'concert', label: 'Concert' },
    { value: 'sports', label: 'Sports' },
    { value: 'other', label: 'Other' }
  ];

  res.json({
    success: true,
    data: {
      categories
    }
  });
});

// @route   GET /api/events/stats/overview
// @desc    Get event statistics
// @access  Private (Employee/Admin)
router.get('/stats/overview', authenticate, authorize('employee', 'admin'), async (req, res) => {
  try {
    const totalEvents = await Event.countDocuments();
    const publishedEvents = await Event.countDocuments({ status: 'published' });
    const draftEvents = await Event.countDocuments({ status: 'draft' });
    const cancelledEvents = await Event.countDocuments({ status: 'cancelled' });
    const completedEvents = await Event.countDocuments({ status: 'completed' });

    const eventsByCategory = await Event.aggregate([
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 }
        }
      }
    ]);

    const upcomingEvents = await Event.find({
      status: 'published',
      date: { $gte: new Date() }
    })
    .populate('organizer', 'firstName lastName')
    .sort({ date: 1 })
    .limit(5);

    // Events created in the last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const newEventsThisMonth = await Event.countDocuments({
      createdAt: { $gte: thirtyDaysAgo }
    });

    res.json({
      success: true,
      data: {
        overview: {
          totalEvents,
          publishedEvents,
          draftEvents,
          cancelledEvents,
          completedEvents,
          newEventsThisMonth
        },
        eventsByCategory: eventsByCategory.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
        upcomingEvents
      }
    });
  } catch (error) {
    console.error('Get event stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching event statistics'
    });
  }
});

// @route   GET /api/events/my-events
// @desc    Get events created by current user
// @access  Private (Employee/Admin)
router.get('/my-events', authenticate, authorize('employee', 'admin'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const status = req.query.status || '';

    let query = { organizer: req.user._id };
    
    if (status) {
      query.status = status;
    }

    const events = await Event.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Event.countDocuments(query);

    res.json({
      success: true,
      data: {
        events,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get my events error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching your events'
    });
  }
});

module.exports = router;
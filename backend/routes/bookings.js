const express = require('express');
const { body, validationResult } = require('express-validator');
const Booking = require('../models/Booking');
const Event = require('../models/Event');
const Payment = require('../models/Payment');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Validation middleware for booking creation
const bookingValidation = [
  body('event')
    .isMongoId()
    .withMessage('Valid event ID is required'),
  body('tickets')
    .isArray({ min: 1 })
    .withMessage('At least one ticket type is required'),
  body('tickets.*.type')
    .isIn(['regular', 'vip', 'student'])
    .withMessage('Invalid ticket type'),
  body('tickets.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Ticket quantity must be at least 1'),
  body('attendeeInfo.firstName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  body('attendeeInfo.lastName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  body('attendeeInfo.email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('attendeeInfo.phone')
    .matches(/^(\+254|0)[17]\d{8}$/)
    .withMessage('Please provide a valid Kenyan phone number')
];

// @route   GET /api/bookings
// @desc    Get bookings (filtered by user role)
// @access  Private
router.get('/', authenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const status = req.query.status || '';
    const eventId = req.query.event || '';

    let query = {};

    // Regular users can only see their own bookings
    if (req.user.role === 'user') {
      query.user = req.user._id;
    }

    // Filter by status if provided
    if (status) {
      query.status = status;
    }

    // Filter by event if provided
    if (eventId) {
      query.event = eventId;
    }

    const bookings = await Booking.find(query)
      .populate('user', 'firstName lastName email phone')
      .populate('event', 'title date venue category pricing')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Booking.countDocuments(query);

    res.json({
      success: true,
      data: {
        bookings,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings'
    });
  }
});

// @route   GET /api/bookings/:id
// @desc    Get single booking by ID
// @access  Private
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id)
      .populate('user', 'firstName lastName email phone')
      .populate('event', 'title date venue category pricing organizer')
      .populate('event.organizer', 'firstName lastName email phone');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // Check if user can access this booking
    const canAccess = req.user.role === 'admin' || 
                     req.user.role === 'employee' ||
                     booking.user._id.toString() === req.user._id.toString();

    if (!canAccess) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Get payment information
    const payment = await Payment.findOne({ booking: id });

    res.json({
      success: true,
      data: {
        booking,
        payment
      }
    });
  } catch (error) {
    console.error('Get booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking'
    });
  }
});

// @route   POST /api/bookings
// @desc    Create new booking
// @access  Private (User)
router.post('/', authenticate, bookingValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { event: eventId, tickets, attendeeInfo, specialRequests } = req.body;

    // Get event details
    const event = await Event.findById(eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    if (event.status !== 'published') {
      return res.status(400).json({
        success: false,
        message: 'Event is not available for booking'
      });
    }

    if (new Date(event.date) <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot book tickets for past events'
      });
    }

    // Validate ticket availability and calculate total
    let totalAmount = 0;
    const bookingTickets = [];

    for (const ticket of tickets) {
      const { type, quantity } = ticket;
      
      // Check availability
      if (event.availableTickets[type] < quantity) {
        return res.status(400).json({
          success: false,
          message: `Not enough ${type} tickets available. Only ${event.availableTickets[type]} left.`
        });
      }

      // Calculate price
      const price = event.pricing[type];
      const ticketTotal = price * quantity;
      totalAmount += ticketTotal;

      bookingTickets.push({
        type,
        quantity,
        price
      });

      // Update available tickets
      event.availableTickets[type] -= quantity;
    }

    // Create booking
    const booking = new Booking({
      user: req.user._id,
      event: eventId,
      tickets: bookingTickets,
      totalAmount,
      attendeeInfo,
      specialRequests
    });

    await booking.save();
    await event.save();

    // Populate booking data
    await booking.populate('user', 'firstName lastName email phone');
    await booking.populate('event', 'title date venue category');

    res.status(201).json({
      success: true,
      message: 'Booking created successfully',
      data: {
        booking
      }
    });
  } catch (error) {
    console.error('Create booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating booking'
    });
  }
});

// @route   PATCH /api/bookings/:id/status
// @desc    Update booking status
// @access  Private (Admin/Employee or booking owner)
router.patch('/:id/status',
  authenticate,
  [
    body('status')
      .isIn(['pending', 'confirmed', 'cancelled', 'refunded'])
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
      const { status, cancellationReason } = req.body;

      const booking = await Booking.findById(id)
        .populate('event', 'title date availableTickets');

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      // Check permissions
      const canUpdate = req.user.role === 'admin' || 
                       req.user.role === 'employee' ||
                       (booking.user.toString() === req.user._id.toString() && status === 'cancelled');

      if (!canUpdate) {
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      // Handle cancellation
      if (status === 'cancelled' && booking.status !== 'cancelled') {
        // Check if booking can be cancelled
        if (!booking.canBeCancelled()) {
          return res.status(400).json({
            success: false,
            message: 'Booking cannot be cancelled. Events can only be cancelled 24 hours before the event date.'
          });
        }

        // Restore ticket availability
        const event = booking.event;
        for (const ticket of booking.tickets) {
          event.availableTickets[ticket.type] += ticket.quantity;
        }
        await event.save();

        booking.cancelledAt = new Date();
        booking.cancellationReason = cancellationReason;
      }

      booking.status = status;
      await booking.save();

      res.json({
        success: true,
        message: `Booking ${status} successfully`,
        data: {
          booking
        }
      });
    } catch (error) {
      console.error('Update booking status error:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating booking status'
      });
    }
  }
);

// @route   POST /api/bookings/:id/checkin
// @desc    Check in attendee
// @access  Private (Admin/Employee)
router.post('/:id/checkin', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id)
      .populate('event', 'title date');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    if (booking.status !== 'confirmed') {
      return res.status(400).json({
        success: false,
        message: 'Only confirmed bookings can be checked in'
      });
    }

    if (booking.checkedIn) {
      return res.status(400).json({
        success: false,
        message: 'Attendee has already been checked in'
      });
    }

    booking.checkedIn = true;
    booking.checkedInAt = new Date();
    await booking.save();

    res.json({
      success: true,
      message: 'Attendee checked in successfully',
      data: {
        booking
      }
    });
  } catch (error) {
    console.error('Check in error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking in attendee'
    });
  }
});

// @route   GET /api/bookings/event/:eventId
// @desc    Get bookings for specific event
// @access  Private (Admin/Employee/Event organizer)
router.get('/event/:eventId', authenticate, async (req, res) => {
  try {
    const { eventId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    const status = req.query.status || '';

    // Check if user can access this event's bookings
    if (req.user.role === 'user') {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // For employees, check if they are the event organizer
    if (req.user.role === 'employee') {
      const event = await Event.findById(eventId);
      if (!event || event.organizer.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only view bookings for your own events.'
        });
      }
    }

    let query = { event: eventId };
    if (status) {
      query.status = status;
    }

    const bookings = await Booking.find(query)
      .populate('user', 'firstName lastName email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Booking.countDocuments(query);

    // Get booking statistics
    const stats = await Booking.aggregate([
      { $match: { event: mongoose.Types.ObjectId(eventId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalTickets: { $sum: { $sum: '$tickets.quantity' } },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        bookings,
        stats,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get event bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching event bookings'
    });
  }
});

// @route   GET /api/bookings/stats/overview
// @desc    Get booking statistics
// @access  Private (Admin/Employee)
router.get('/stats/overview', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const totalBookings = await Booking.countDocuments();
    const confirmedBookings = await Booking.countDocuments({ status: 'confirmed' });
    const pendingBookings = await Booking.countDocuments({ status: 'pending' });
    const cancelledBookings = await Booking.countDocuments({ status: 'cancelled' });

    const bookingsByStatus = await Booking.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);

    const recentBookings = await Booking.find()
      .populate('user', 'firstName lastName email')
      .populate('event', 'title date')
      .sort({ createdAt: -1 })
      .limit(5);

    // Bookings created in the last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const newBookingsThisMonth = await Booking.countDocuments({
      createdAt: { $gte: thirtyDaysAgo }
    });

    // Total revenue from confirmed bookings
    const revenueStats = await Booking.aggregate([
      { $match: { status: 'confirmed' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalAmount' },
          averageBookingValue: { $avg: '$totalAmount' }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        overview: {
          totalBookings,
          confirmedBookings,
          pendingBookings,
          cancelledBookings,
          newBookingsThisMonth
        },
        bookingsByStatus: bookingsByStatus.reduce((acc, item) => {
          acc[item._id] = {
            count: item.count,
            totalAmount: item.totalAmount
          };
          return acc;
        }, {}),
        revenue: revenueStats[0] || { totalRevenue: 0, averageBookingValue: 0 },
        recentBookings
      }
    });
  } catch (error) {
    console.error('Get booking stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking statistics'
    });
  }
});

// @route   GET /api/bookings/my-bookings
// @desc    Get current user's bookings
// @access  Private (User)
router.get('/my-bookings', authenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const status = req.query.status || '';

    let query = { user: req.user._id };
    
    if (status) {
      query.status = status;
    }

    const bookings = await Booking.find(query)
      .populate('event', 'title date venue category images')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Booking.countDocuments(query);

    res.json({
      success: true,
      data: {
        bookings,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get my bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching your bookings'
    });
  }
});

module.exports = router;
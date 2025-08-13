const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');

const router = express.Router();

// @route   GET /api/reports/dashboard
// @desc    Get dashboard overview data
// @access  Private (Admin/Employee)
router.get('/dashboard', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // User statistics
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ isActive: true });
    const newUsersThisMonth = await User.countDocuments({
      createdAt: { $gte: startOfMonth }
    });

    // Event statistics
    const totalEvents = await Event.countDocuments();
    const publishedEvents = await Event.countDocuments({ status: 'published' });
    const upcomingEvents = await Event.countDocuments({
      status: 'published',
      date: { $gte: now }
    });
    const newEventsThisMonth = await Event.countDocuments({
      createdAt: { $gte: startOfMonth }
    });

    // Booking statistics
    const totalBookings = await Booking.countDocuments();
    const confirmedBookings = await Booking.countDocuments({ status: 'confirmed' });
    const newBookingsThisMonth = await Booking.countDocuments({
      createdAt: { $gte: startOfMonth }
    });

    // Revenue statistics
    const totalRevenue = await Payment.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    const monthlyRevenue = await Payment.aggregate([
      { 
        $match: { 
          status: 'completed',
          createdAt: { $gte: startOfMonth }
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    // Recent activity
    const recentBookings = await Booking.find()
      .populate('user', 'firstName lastName')
      .populate('event', 'title date')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentPayments = await Payment.find({ status: 'completed' })
      .populate('user', 'firstName lastName')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      success: true,
      data: {
        overview: {
          users: {
            total: totalUsers,
            active: activeUsers,
            newThisMonth: newUsersThisMonth
          },
          events: {
            total: totalEvents,
            published: publishedEvents,
            upcoming: upcomingEvents,
            newThisMonth: newEventsThisMonth
          },
          bookings: {
            total: totalBookings,
            confirmed: confirmedBookings,
            newThisMonth: newBookingsThisMonth
          },
          revenue: {
            total: totalRevenue[0]?.total || 0,
            thisMonth: monthlyRevenue[0]?.total || 0
          }
        },
        recentActivity: {
          bookings: recentBookings,
          payments: recentPayments
        }
      }
    });
  } catch (error) {
    console.error('Dashboard report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating dashboard report'
    });
  }
});

// @route   GET /api/reports/revenue
// @desc    Get revenue report
// @access  Private (Admin/Employee)
router.get('/revenue', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { startDate, endDate, period = 'daily' } = req.query;

    let matchStage = { status: 'completed' };
    
    if (startDate && endDate) {
      matchStage.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Group by period
    let groupStage;
    switch (period) {
      case 'daily':
        groupStage = {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 },
          avgTransaction: { $avg: '$amount' }
        };
        break;
      case 'weekly':
        groupStage = {
          _id: {
            year: { $year: '$createdAt' },
            week: { $week: '$createdAt' }
          },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 },
          avgTransaction: { $avg: '$amount' }
        };
        break;
      case 'monthly':
        groupStage = {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 },
          avgTransaction: { $avg: '$amount' }
        };
        break;
      default:
        groupStage = {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 },
          avgTransaction: { $avg: '$amount' }
        };
    }

    const revenueData = await Payment.aggregate([
      { $match: matchStage },
      { $group: groupStage },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.week': 1 } }
    ]);

    // Revenue by payment method
    const revenueByMethod = await Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$paymentMethod',
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 }
        }
      }
    ]);

    // Top events by revenue
    const topEventsByRevenue = await Payment.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'bookings',
          localField: 'booking',
          foreignField: '_id',
          as: 'booking'
        }
      },
      { $unwind: '$booking' },
      {
        $lookup: {
          from: 'events',
          localField: 'booking.event',
          foreignField: '_id',
          as: 'event'
        }
      },
      { $unwind: '$event' },
      {
        $group: {
          _id: '$event._id',
          eventTitle: { $first: '$event.title' },
          eventDate: { $first: '$event.date' },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 }
        }
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 }
    ]);

    // Summary statistics
    const summary = await Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amount' },
          totalTransactions: { $sum: 1 },
          avgTransaction: { $avg: '$amount' },
          minTransaction: { $min: '$amount' },
          maxTransaction: { $max: '$amount' }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        summary: summary[0] || {
          totalRevenue: 0,
          totalTransactions: 0,
          avgTransaction: 0,
          minTransaction: 0,
          maxTransaction: 0
        },
        revenueData,
        revenueByMethod,
        topEventsByRevenue
      }
    });
  } catch (error) {
    console.error('Revenue report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating revenue report'
    });
  }
});

// @route   GET /api/reports/events
// @desc    Get events report
// @access  Private (Admin/Employee)
router.get('/events', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { startDate, endDate, category, status } = req.query;

    let matchStage = {};
    
    if (startDate && endDate) {
      matchStage.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    if (category) {
      matchStage.category = category;
    }

    if (status) {
      matchStage.status = status;
    }

    // Events by category
    const eventsByCategory = await Event.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          avgCapacity: { $avg: '$venue.capacity' }
        }
      }
    ]);

    // Events by status
    const eventsByStatus = await Event.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Events by month
    const eventsByMonth = await Event.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Top events by bookings
    const topEventsByBookings = await Event.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'bookings',
          localField: '_id',
          foreignField: 'event',
          as: 'bookings'
        }
      },
      {
        $project: {
          title: 1,
          date: 1,
          category: 1,
          status: 1,
          bookingCount: { $size: '$bookings' },
          confirmedBookings: {
            $size: {
              $filter: {
                input: '$bookings',
                cond: { $eq: ['$$this.status', 'confirmed'] }
              }
            }
          }
        }
      },
      { $sort: { bookingCount: -1 } },
      { $limit: 10 }
    ]);

    // Events by organizer
    const eventsByOrganizer = await Event.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'users',
          localField: 'organizer',
          foreignField: '_id',
          as: 'organizer'
        }
      },
      { $unwind: '$organizer' },
      {
        $group: {
          _id: '$organizer._id',
          organizerName: { $first: { $concat: ['$organizer.firstName', ' ', '$organizer.lastName'] } },
          eventCount: { $sum: 1 }
        }
      },
      { $sort: { eventCount: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: {
        eventsByCategory,
        eventsByStatus,
        eventsByMonth,
        topEventsByBookings,
        eventsByOrganizer
      }
    });
  } catch (error) {
    console.error('Events report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating events report'
    });
  }
});

// @route   GET /api/reports/bookings
// @desc    Get bookings report
// @access  Private (Admin/Employee)
router.get('/bookings', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { startDate, endDate, status, eventId } = req.query;

    let matchStage = {};
    
    if (startDate && endDate) {
      matchStage.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    if (status) {
      matchStage.status = status;
    }

    if (eventId) {
      matchStage.event = mongoose.Types.ObjectId(eventId);
    }

    // Bookings by status
    const bookingsByStatus = await Booking.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
          avgAmount: { $avg: '$totalAmount' }
        }
      }
    ]);

    // Bookings by month
    const bookingsByMonth = await Booking.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Ticket type distribution
    const ticketTypeDistribution = await Booking.aggregate([
      { $match: matchStage },
      { $unwind: '$tickets' },
      {
        $group: {
          _id: '$tickets.type',
          totalQuantity: { $sum: '$tickets.quantity' },
          totalRevenue: { $sum: { $multiply: ['$tickets.quantity', '$tickets.price'] } },
          avgPrice: { $avg: '$tickets.price' }
        }
      }
    ]);

    // Top customers by bookings
    const topCustomers = await Booking.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $group: {
          _id: '$user._id',
          customerName: { $first: { $concat: ['$user.firstName', ' ', '$user.lastName'] } },
          customerEmail: { $first: '$user.email' },
          bookingCount: { $sum: 1 },
          totalSpent: { $sum: '$totalAmount' }
        }
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 10 }
    ]);

    // Cancellation analysis
    const cancellationAnalysis = await Booking.aggregate([
      { 
        $match: { 
          ...matchStage,
          status: 'cancelled'
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m',
              date: '$cancelledAt'
            }
          },
          count: { $sum: 1 },
          totalLostRevenue: { $sum: '$totalAmount' }
        }
      },
      { $sort: { '_id': 1 } }
    ]);

    res.json({
      success: true,
      data: {
        bookingsByStatus,
        bookingsByMonth,
        ticketTypeDistribution,
        topCustomers,
        cancellationAnalysis
      }
    });
  } catch (error) {
    console.error('Bookings report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating bookings report'
    });
  }
});

// @route   GET /api/reports/users
// @desc    Get users report
// @access  Private (Admin/Employee)
router.get('/users', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { startDate, endDate, role } = req.query;

    let matchStage = {};
    
    if (startDate && endDate) {
      matchStage.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    if (role) {
      matchStage.role = role;
    }

    // Users by role
    const usersByRole = await User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: {
            $sum: {
              $cond: [{ $eq: ['$isActive', true] }, 1, 0]
            }
          }
        }
      }
    ]);

    // User registration trends
    const registrationTrends = await User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // User activity (based on last login)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const userActivity = await User.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          activeLastMonth: {
            $sum: {
              $cond: [
                { $gte: ['$lastLogin', thirtyDaysAgo] },
                1,
                0
              ]
            }
          },
          neverLoggedIn: {
            $sum: {
              $cond: [
                { $eq: ['$lastLogin', null] },
                1,
                0
              ]
            }
          }
        }
      }
    ]);

    // Top users by bookings
    const topUsersByBookings = await User.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: 'bookings',
          localField: '_id',
          foreignField: 'user',
          as: 'bookings'
        }
      },
      {
        $project: {
          firstName: 1,
          lastName: 1,
          email: 1,
          role: 1,
          bookingCount: { $size: '$bookings' },
          totalSpent: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: '$bookings',
                    cond: { $eq: ['$$this.status', 'confirmed'] }
                  }
                },
                as: 'booking',
                in: '$$booking.totalAmount'
              }
            }
          }
        }
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: {
        usersByRole,
        registrationTrends,
        userActivity: userActivity[0] || {
          totalUsers: 0,
          activeLastMonth: 0,
          neverLoggedIn: 0
        },
        topUsersByBookings
      }
    });
  } catch (error) {
    console.error('Users report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating users report'
    });
  }
});

// @route   GET /api/reports/export/:type
// @desc    Export report data as CSV
// @access  Private (Admin/Employee)
router.get('/export/:type', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const { type } = req.params;
    const { startDate, endDate } = req.query;

    let data = [];
    let filename = '';
    let headers = [];

    switch (type) {
      case 'bookings':
        const bookings = await Booking.find({
          ...(startDate && endDate && {
            createdAt: {
              $gte: new Date(startDate),
              $lte: new Date(endDate)
            }
          })
        })
        .populate('user', 'firstName lastName email')
        .populate('event', 'title date category')
        .sort({ createdAt: -1 });

        headers = ['Booking ID', 'User', 'Email', 'Event', 'Date', 'Status', 'Amount', 'Created At'];
        data = bookings.map(booking => [
          booking.bookingId,
          `${booking.user.firstName} ${booking.user.lastName}`,
          booking.user.email,
          booking.event.title,
          booking.event.date.toISOString().split('T')[0],
          booking.status,
          booking.totalAmount,
          booking.createdAt.toISOString().split('T')[0]
        ]);
        filename = `bookings_${Date.now()}.csv`;
        break;

      case 'payments':
        const payments = await Payment.find({
          ...(startDate && endDate && {
            createdAt: {
              $gte: new Date(startDate),
              $lte: new Date(endDate)
            }
          })
        })
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 });

        headers = ['Transaction ID', 'User', 'Email', 'Amount', 'Method', 'Status', 'Created At'];
        data = payments.map(payment => [
          payment.transactionId,
          `${payment.user.firstName} ${payment.user.lastName}`,
          payment.user.email,
          payment.amount,
          payment.paymentMethod,
          payment.status,
          payment.createdAt.toISOString().split('T')[0]
        ]);
        filename = `payments_${Date.now()}.csv`;
        break;

      case 'events':
        const events = await Event.find({
          ...(startDate && endDate && {
            createdAt: {
              $gte: new Date(startDate),
              $lte: new Date(endDate)
            }
          })
        })
        .populate('organizer', 'firstName lastName email')
        .sort({ createdAt: -1 });

        headers = ['Title', 'Category', 'Date', 'Venue', 'City', 'Status', 'Organizer', 'Created At'];
        data = events.map(event => [
          event.title,
          event.category,
          event.date.toISOString().split('T')[0],
          event.venue.name,
          event.venue.city,
          event.status,
          `${event.organizer.firstName} ${event.organizer.lastName}`,
          event.createdAt.toISOString().split('T')[0]
        ]);
        filename = `events_${Date.now()}.csv`;
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid export type'
        });
    }

    // Generate CSV content
    const csvContent = [
      headers.join(','),
      ...data.map(row => row.map(field => `"${field}"`).join(','))
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error exporting report'
    });
  }
});

module.exports = router;
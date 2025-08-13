const express = require('express');
const axios = require('axios');
const { body, validationResult } = require('express-validator');
const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// M-Pesa API configuration
const MPESA_BASE_URL = process.env.NODE_ENV === 'production' 
  ? 'https://api.safaricom.co.ke' 
  : 'https://sandbox.safaricom.co.ke';

// Generate M-Pesa access token
const getMpesaAccessToken = async () => {
  try {
    const auth = Buffer.from(
      `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
    ).toString('base64');

    const response = await axios.get(
      `${MPESA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: {
          Authorization: `Basic ${auth}`
        }
      }
    );

    return response.data.access_token;
  } catch (error) {
    console.error('M-Pesa token error:', error.response?.data || error.message);
    throw new Error('Failed to get M-Pesa access token');
  }
};

// Generate M-Pesa password
const generateMpesaPassword = () => {
  const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, -3);
  const password = Buffer.from(
    `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`
  ).toString('base64');
  
  return { password, timestamp };
};

// @route   POST /api/payments/mpesa/initiate
// @desc    Initiate M-Pesa STK Push payment
// @access  Private
router.post('/mpesa/initiate',
  authenticate,
  [
    body('bookingId')
      .isMongoId()
      .withMessage('Valid booking ID is required'),
    body('phoneNumber')
      .matches(/^254[17]\d{8}$/)
      .withMessage('Please provide a valid M-Pesa phone number (254XXXXXXXXX)')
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

      const { bookingId, phoneNumber } = req.body;

      // Get booking details
      const booking = await Booking.findById(bookingId)
        .populate('event', 'title')
        .populate('user', 'firstName lastName');

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      // Check if user owns this booking
      if (booking.user._id.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      // Check if booking is already paid
      if (booking.paymentStatus === 'paid') {
        return res.status(400).json({
          success: false,
          message: 'Booking is already paid'
        });
      }

      // Check if there's already a pending payment
      const existingPayment = await Payment.findOne({
        booking: bookingId,
        status: { $in: ['pending', 'processing'] }
      });

      if (existingPayment) {
        return res.status(400).json({
          success: false,
          message: 'Payment is already in progress'
        });
      }

      // Create payment record
      const payment = new Payment({
        booking: bookingId,
        user: req.user._id,
        amount: booking.totalAmount,
        paymentMethod: 'mpesa',
        status: 'pending',
        mpesaDetails: {
          phoneNumber: phoneNumber
        },
        metadata: {
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          source: 'web'
        }
      });

      await payment.save();

      // Get M-Pesa access token
      const accessToken = await getMpesaAccessToken();
      const { password, timestamp } = generateMpesaPassword();

      // Prepare STK Push request
      const stkPushData = {
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: Math.round(booking.totalAmount),
        PartyA: phoneNumber,
        PartyB: process.env.MPESA_SHORTCODE,
        PhoneNumber: phoneNumber,
        CallBackURL: process.env.MPESA_CALLBACK_URL,
        AccountReference: booking.bookingId,
        TransactionDesc: `Payment for ${booking.event.title}`
      };

      // Send STK Push request
      const stkResponse = await axios.post(
        `${MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
        stkPushData,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      // Update payment with M-Pesa response
      payment.mpesaDetails.checkoutRequestId = stkResponse.data.CheckoutRequestID;
      payment.mpesaDetails.merchantRequestId = stkResponse.data.MerchantRequestID;
      payment.status = 'processing';
      payment.gatewayResponse = stkResponse.data;

      await payment.save();

      res.json({
        success: true,
        message: 'Payment initiated successfully. Please complete the payment on your phone.',
        data: {
          payment: {
            transactionId: payment.transactionId,
            amount: payment.amount,
            status: payment.status
          },
          mpesaResponse: {
            checkoutRequestId: stkResponse.data.CheckoutRequestID,
            merchantRequestId: stkResponse.data.MerchantRequestID,
            responseCode: stkResponse.data.ResponseCode,
            responseDescription: stkResponse.data.ResponseDescription
          }
        }
      });
    } catch (error) {
      console.error('M-Pesa initiate error:', error.response?.data || error.message);
      res.status(500).json({
        success: false,
        message: 'Error initiating payment'
      });
    }
  }
);

// @route   POST /api/payments/mpesa/callback
// @desc    M-Pesa callback endpoint
// @access  Public (M-Pesa service)
router.post('/mpesa/callback', async (req, res) => {
  try {
    const { Body } = req.body;
    const { stkCallback } = Body;

    const {
      MerchantRequestID,
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata
    } = stkCallback;

    // Find payment by checkout request ID
    const payment = await Payment.findOne({
      'mpesaDetails.checkoutRequestId': CheckoutRequestID
    }).populate('booking');

    if (!payment) {
      console.error('Payment not found for CheckoutRequestID:', CheckoutRequestID);
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Success' });
    }

    // Update payment details
    payment.mpesaDetails.resultCode = ResultCode;
    payment.mpesaDetails.resultDesc = ResultDesc;
    payment.gatewayResponse = { ...payment.gatewayResponse, callback: stkCallback };

    if (ResultCode === 0) {
      // Payment successful
      const metadata = CallbackMetadata.Item;
      const mpesaReceiptNumber = metadata.find(item => item.Name === 'MpesaReceiptNumber')?.Value;
      const transactionDate = metadata.find(item => item.Name === 'TransactionDate')?.Value;
      const amount = metadata.find(item => item.Name === 'Amount')?.Value;

      payment.status = 'completed';
      payment.mpesaDetails.mpesaReceiptNumber = mpesaReceiptNumber;
      payment.mpesaDetails.transactionDate = new Date(transactionDate.toString());
      payment.completedAt = new Date();

      // Update booking status
      const booking = payment.booking;
      booking.paymentStatus = 'paid';
      booking.status = 'confirmed';
      booking.paymentReference = mpesaReceiptNumber;
      booking.paymentMethod = 'mpesa';

      await booking.save();
    } else {
      // Payment failed
      payment.status = 'failed';
      payment.failureReason = ResultDesc;
      payment.failedAt = new Date();

      // Update booking status
      const booking = payment.booking;
      booking.paymentStatus = 'failed';

      await booking.save();
    }

    await payment.save();

    // Acknowledge M-Pesa
    res.status(200).json({
      ResultCode: 0,
      ResultDesc: 'Success'
    });
  } catch (error) {
    console.error('M-Pesa callback error:', error);
    res.status(200).json({
      ResultCode: 1,
      ResultDesc: 'Error processing callback'
    });
  }
});

// @route   GET /api/payments/status/:transactionId
// @desc    Check payment status
// @access  Private
router.get('/status/:transactionId', authenticate, async (req, res) => {
  try {
    const { transactionId } = req.params;

    const payment = await Payment.findOne({ transactionId })
      .populate('booking', 'bookingId status paymentStatus')
      .populate('user', 'firstName lastName email');

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    // Check if user can access this payment
    const canAccess = req.user.role === 'admin' || 
                     req.user.role === 'employee' ||
                     payment.user._id.toString() === req.user._id.toString();

    if (!canAccess) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: {
        payment: {
          transactionId: payment.transactionId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          createdAt: payment.createdAt,
          completedAt: payment.completedAt,
          mpesaReceiptNumber: payment.mpesaDetails?.mpesaReceiptNumber,
          failureReason: payment.failureReason
        },
        booking: payment.booking
      }
    });
  } catch (error) {
    console.error('Get payment status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching payment status'
    });
  }
});

// @route   GET /api/payments
// @desc    Get payments (filtered by user role)
// @access  Private
router.get('/', authenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const status = req.query.status || '';
    const method = req.query.method || '';

    let query = {};

    // Regular users can only see their own payments
    if (req.user.role === 'user') {
      query.user = req.user._id;
    }

    if (status) {
      query.status = status;
    }

    if (method) {
      query.paymentMethod = method;
    }

    const payments = await Payment.find(query)
      .populate('user', 'firstName lastName email')
      .populate('booking', 'bookingId event')
      .populate('booking.event', 'title date')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Payment.countDocuments(query);

    res.json({
      success: true,
      data: {
        payments,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching payments'
    });
  }
});

// @route   POST /api/payments/:id/refund
// @desc    Initiate payment refund
// @access  Private (Admin only)
router.post('/:id/refund',
  authenticate,
  authorize('admin'),
  [
    body('reason')
      .trim()
      .isLength({ min: 5, max: 200 })
      .withMessage('Refund reason must be between 5 and 200 characters'),
    body('amount')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Refund amount must be 0 or greater')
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
      const { reason, amount } = req.body;

      const payment = await Payment.findById(id)
        .populate('booking');

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: 'Payment not found'
        });
      }

      if (!payment.canBeRefunded()) {
        return res.status(400).json({
          success: false,
          message: 'Payment cannot be refunded'
        });
      }

      // Initiate refund
      await payment.initiateRefund(amount, reason);

      // Update booking status
      const booking = payment.booking;
      booking.status = 'refunded';
      booking.paymentStatus = 'refunded';
      await booking.save();

      res.json({
        success: true,
        message: 'Refund initiated successfully',
        data: {
          payment: {
            transactionId: payment.transactionId,
            status: payment.status,
            refundInfo: payment.refundInfo
          }
        }
      });
    } catch (error) {
      console.error('Refund error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Error processing refund'
      });
    }
  }
);

// @route   GET /api/payments/stats/overview
// @desc    Get payment statistics
// @access  Private (Admin/Employee)
router.get('/stats/overview', authenticate, authorize('admin', 'employee'), async (req, res) => {
  try {
    const totalPayments = await Payment.countDocuments();
    const completedPayments = await Payment.countDocuments({ status: 'completed' });
    const pendingPayments = await Payment.countDocuments({ status: 'pending' });
    const failedPayments = await Payment.countDocuments({ status: 'failed' });

    const paymentsByStatus = await Payment.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);

    const paymentsByMethod = await Payment.aggregate([
      {
        $group: {
          _id: '$paymentMethod',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);

    // Revenue statistics
    const revenueStats = await Payment.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amount' },
          averagePayment: { $avg: '$amount' },
          count: { $sum: 1 }
        }
      }
    ]);

    // Daily revenue for the last 30 days
    const dailyRevenue = await Payment.getDailyRevenue(30);

    res.json({
      success: true,
      data: {
        overview: {
          totalPayments,
          completedPayments,
          pendingPayments,
          failedPayments
        },
        paymentsByStatus: paymentsByStatus.reduce((acc, item) => {
          acc[item._id] = {
            count: item.count,
            totalAmount: item.totalAmount
          };
          return acc;
        }, {}),
        paymentsByMethod: paymentsByMethod.reduce((acc, item) => {
          acc[item._id] = {
            count: item.count,
            totalAmount: item.totalAmount
          };
          return acc;
        }, {}),
        revenue: revenueStats[0] || { totalRevenue: 0, averagePayment: 0, count: 0 },
        dailyRevenue
      }
    });
  } catch (error) {
    console.error('Get payment stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching payment statistics'
    });
  }
});

module.exports = router;
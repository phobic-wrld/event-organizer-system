# Event Organizer System

A comprehensive event management platform built with Node.js, Express, MongoDB, and React. The system supports three user roles (Admin, Employee, User) with features like event creation, booking management, M-Pesa payment integration, and comprehensive reporting.

## Features

### User Management
- **Three User Roles**: Admin, Employee, and User with different access levels
- **Authentication**: JWT-based authentication with secure password hashing
- **Profile Management**: Users can update their profiles and change passwords
- **Password Recovery**: Forgot password functionality with email notifications

### Event Management
- **Event Creation**: Employees can create and manage events
- **Event Categories**: Support for various event types (wedding, corporate, birthday, etc.)
- **Venue Management**: Detailed venue information with capacity management
- **Ticket Types**: Multiple ticket types (regular, VIP, student) with different pricing
- **Event Status**: Draft, published, cancelled, and completed statuses

### Booking System
- **Ticket Booking**: Users can book tickets for published events
- **Booking Management**: View, cancel, and manage bookings
- **Attendee Information**: Collect attendee details for each booking
- **Check-in System**: QR code-based check-in for events

### Payment Integration
- **M-Pesa Integration**: Seamless mobile money payments
- **Payment Tracking**: Real-time payment status updates
- **Refund Management**: Admin can process refunds
- **Payment Reports**: Comprehensive payment analytics

### Reporting & Analytics
- **Dashboard Analytics**: Overview of system metrics
- **Revenue Reports**: Detailed financial reporting
- **Event Analytics**: Event performance metrics
- **User Analytics**: User engagement statistics
- **Export Functionality**: CSV export for all reports

### Security Features
- **Rate Limiting**: Protection against brute force attacks
- **Input Validation**: Comprehensive data validation
- **CORS Protection**: Cross-origin request security
- **Helmet Security**: Additional security headers
- **Role-based Access Control**: Granular permission system

## Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM for MongoDB
- **JWT** - Authentication tokens
- **bcryptjs** - Password hashing
- **Nodemailer** - Email functionality
- **Axios** - HTTP client for M-Pesa integration

### Frontend
- **React** - UI library
- **React Router** - Client-side routing
- **React Query** - Data fetching and caching
- **React Hook Form** - Form management
- **Tailwind CSS** - Utility-first CSS framework
- **Lucide React** - Icon library
- **React Hot Toast** - Notifications

## Installation & Setup

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn package manager

### Backend Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/Hassankaif/Event-Management-System.git
   cd Event-Management-System/backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp .env.example .env
   ```
   
   Update the `.env` file with your configuration:
   ```env
   # Database
   MONGODB_URI=mongodb://localhost:27017/event-organizer
   
   # JWT
   JWT_SECRET=your-super-secret-jwt-key-here
   JWT_EXPIRE=7d
   
   # Server
   PORT=5000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:3000
   
   # Email Configuration
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-app-password
   
   # M-Pesa Configuration
   MPESA_CONSUMER_KEY=your-mpesa-consumer-key
   MPESA_CONSUMER_SECRET=your-mpesa-consumer-secret
   MPESA_SHORTCODE=your-shortcode
   MPESA_PASSKEY=your-passkey
   MPESA_CALLBACK_URL=http://localhost:5000/api/payments/mpesa/callback
   ```

4. **Start the backend server**
   ```bash
   npm start
   # or for development
   npm run dev
   ```

   The backend server will run on `http://localhost:5000`

### Frontend Setup

1. **Navigate to frontend directory**
   ```bash
   cd ../frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the frontend development server**
   ```bash
   npm start
   ```

   The frontend will run on `http://localhost:3000`

### Database Setup

1. **Start MongoDB**
   ```bash
   # Using MongoDB service
   sudo systemctl start mongod
   
   # Or using Docker
   docker run -d -p 27017:27017 --name mongodb mongo:latest
   ```

2. **Create initial admin user** (Optional)
   You can create an admin user through the registration endpoint or directly in the database.

## API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password/:token` - Reset password
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/update-profile` - Update user profile
- `POST /api/auth/change-password` - Change password

### Events Endpoints
- `GET /api/events` - Get all events (with filtering)
- `GET /api/events/:id` - Get single event
- `POST /api/events` - Create new event (Employee/Admin)
- `PUT /api/events/:id` - Update event (Employee/Admin)
- `DELETE /api/events/:id` - Delete event (Employee/Admin)
- `PATCH /api/events/:id/status` - Update event status
- `GET /api/events/categories/list` - Get event categories

### Bookings Endpoints
- `GET /api/bookings` - Get bookings (role-based)
- `GET /api/bookings/:id` - Get single booking
- `POST /api/bookings` - Create new booking
- `PATCH /api/bookings/:id/status` - Update booking status
- `POST /api/bookings/:id/checkin` - Check-in attendee

### Payments Endpoints
- `POST /api/payments/mpesa/initiate` - Initiate M-Pesa payment
- `POST /api/payments/mpesa/callback` - M-Pesa callback (webhook)
- `GET /api/payments/status/:transactionId` - Get payment status
- `GET /api/payments` - Get payments (role-based)
- `POST /api/payments/:id/refund` - Process refund (Admin)

### Reports Endpoints
- `GET /api/reports/dashboard` - Dashboard overview
- `GET /api/reports/revenue` - Revenue reports
- `GET /api/reports/events` - Event reports
- `GET /api/reports/bookings` - Booking reports
- `GET /api/reports/users` - User reports
- `GET /api/reports/export/:type` - Export reports as CSV

## User Roles & Permissions

### Admin
- Full system access
- User management (create, update, delete, activate/deactivate)
- All event management capabilities
- Financial reports and analytics
- System settings and configuration
- Refund processing

### Employee
- Event creation and management
- View and manage bookings for their events
- Basic reporting and analytics
- Profile management

### User
- Browse and view events
- Book tickets and make payments
- View and manage their bookings
- Profile management
- Cancel bookings (within policy)

## M-Pesa Integration

The system integrates with Safaricom's M-Pesa API for mobile payments:

1. **STK Push**: Initiates payment request to user's phone
2. **Callback Handling**: Processes payment confirmations
3. **Status Tracking**: Real-time payment status updates
4. **Refund Support**: Admin can process refunds

### M-Pesa Setup
1. Register for M-Pesa API access at [Safaricom Developer Portal](https://developer.safaricom.co.ke/)
2. Obtain Consumer Key, Consumer Secret, and Passkey
3. Configure callback URL for payment notifications
4. Update environment variables with M-Pesa credentials

## Deployment

### Backend Deployment (Heroku/Railway/DigitalOcean)
1. Set environment variables on your hosting platform
2. Configure MongoDB connection (MongoDB Atlas recommended)
3. Set up email service (SendGrid, Mailgun, etc.)
4. Deploy the application

### Frontend Deployment (Vercel/Netlify)
1. Build the React application: `npm run build`
2. Deploy the build folder to your hosting platform
3. Configure environment variables for API URL

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit your changes: `git commit -am 'Add some feature'`
4. Push to the branch: `git push origin feature-name`
5. Submit a pull request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support and questions, please contact:
- Email: support@eventorganizer.com
- GitHub Issues: [Create an issue](https://github.com/Hassankaif/Event-Management-System/issues)

## Changelog

### Version 1.0.0
- Initial release with core functionality
- User authentication and authorization
- Event management system
- Booking and payment processing
- M-Pesa integration
- Comprehensive reporting
- Responsive web interface
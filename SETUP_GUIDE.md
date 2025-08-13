# Complete Setup Guide - Event Organizer System

This guide will walk you through setting up and connecting the frontend and backend of the Event Organizer System.

## Prerequisites

Before starting, make sure you have:
- **Node.js** (version 16 or higher) - [Download here](https://nodejs.org/)
- **MongoDB** - [Download here](https://www.mongodb.com/try/download/community) or use MongoDB Atlas (cloud)
- **Git** - [Download here](https://git-scm.com/)

## Step 1: Clone and Setup the Project

1. **Clone the repository** (if not already done):
   ```bash
   git clone https://github.com/Hassankaif/Event-Management-System.git
   cd Event-Management-System
   ```

2. **Verify the project structure**:
   ```
   event-organizer-system/
   ├── backend/
   ├── frontend/
   └── README.md
   ```

## Step 2: Setup MongoDB Database

### Option A: Local MongoDB Installation
1. **Install MongoDB** on your system
2. **Start MongoDB service**:
   ```bash
   # On Windows (run as administrator)
   net start MongoDB
   
   # On macOS
   brew services start mongodb/brew/mongodb-community
   
   # On Linux
   sudo systemctl start mongod
   ```

### Option B: MongoDB Atlas (Cloud - Recommended)
1. Go to [MongoDB Atlas](https://www.mongodb.com/atlas)
2. Create a free account and cluster
3. Get your connection string (looks like: `mongodb+srv://username:password@cluster.mongodb.net/event-organizer`)

## Step 3: Backend Setup

1. **Navigate to backend directory**:
   ```bash
   cd backend
   ```

2. **Install backend dependencies**:
   ```bash
   npm install
   ```

3. **Create environment file**:
   ```bash
   # Copy the example file
   cp .env.example .env
   ```

4. **Configure the .env file**:
   Open `.env` file and update these values:
   ```env
   # Database - Use your MongoDB connection string
   MONGODB_URI=mongodb://localhost:27017/event-organizer
   # OR for MongoDB Atlas:
   # MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/event-organizer
   
   # JWT Secret - Generate a random string
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   JWT_EXPIRE=7d
   
   # Server Configuration
   PORT=5000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:3000
   
   # Email Configuration (for password reset - optional for testing)
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-app-password
   
   # M-Pesa Configuration (optional for testing)
   MPESA_CONSUMER_KEY=your-mpesa-consumer-key
   MPESA_CONSUMER_SECRET=your-mpesa-consumer-secret
   MPESA_SHORTCODE=your-shortcode
   MPESA_PASSKEY=your-passkey
   MPESA_CALLBACK_URL=http://localhost:5000/api/payments/mpesa/callback
   ```

5. **Start the backend server**:
   ```bash
   npm start
   ```
   
   You should see:
   ```
   Server is running on port 5000
   Connected to MongoDB
   ```

## Step 4: Frontend Setup

1. **Open a new terminal** and navigate to frontend directory:
   ```bash
   cd frontend
   ```

2. **Install frontend dependencies**:
   ```bash
   npm install
   ```

3. **Start the frontend development server**:
   ```bash
   npm start
   ```
   
   The React app will start and automatically open in your browser at `http://localhost:3000`

## Step 5: Test the Connection

1. **Access the application**:
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:5000/api/health`

2. **Create your first admin user**:
   - Go to `http://localhost:3000/register`
   - Register with your details
   - The first user will automatically be an admin (you can modify this in the backend code)

3. **Test the login**:
   - Go to `http://localhost:3000/login`
   - Use your registered credentials

## Step 6: Create Sample Data (Optional)

You can create sample users and events through the application interface or by making API calls:

### Create Sample Users via API:
```bash
# Create an admin user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Admin",
    "lastName": "User",
    "email": "admin@example.com",
    "phone": "0712345678",
    "password": "password123",
    "role": "admin"
  }'

# Create an employee user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Employee",
    "lastName": "User",
    "email": "employee@example.com",
    "phone": "0712345679",
    "password": "password123",
    "role": "employee"
  }'

# Create a regular user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Regular",
    "lastName": "User",
    "email": "user@example.com",
    "phone": "0712345680",
    "password": "password123",
    "role": "user"
  }'
```

## Troubleshooting

### Common Issues and Solutions:

1. **MongoDB Connection Error**:
   ```
   Error: connect ECONNREFUSED 127.0.0.1:27017
   ```
   **Solution**: Make sure MongoDB is running. Check the service status and start it if needed.

2. **Port Already in Use**:
   ```
   Error: listen EADDRINUSE: address already in use :::5000
   ```
   **Solution**: Kill the process using the port or change the PORT in `.env` file.

3. **CORS Errors**:
   ```
   Access to fetch at 'http://localhost:5000' from origin 'http://localhost:3000' has been blocked by CORS policy
   ```
   **Solution**: Make sure the backend is running and FRONTEND_URL in `.env` matches your frontend URL.

4. **JWT Secret Error**:
   ```
   Error: secretOrPrivateKey has a value of undefined
   ```
   **Solution**: Make sure JWT_SECRET is set in your `.env` file.

5. **Module Not Found Errors**:
   ```
   Error: Cannot find module 'express'
   ```
   **Solution**: Run `npm install` in the respective directory (backend or frontend).

### Checking if Everything is Working:

1. **Backend Health Check**:
   ```bash
   curl http://localhost:5000/api/health
   ```
   Should return: `{"status":"OK","message":"Event Organizer API is running"}`

2. **Frontend Loading**:
   - Visit `http://localhost:3000`
   - You should see the Event Organizer homepage

3. **Database Connection**:
   - Check the backend terminal for "Connected to MongoDB" message
   - No database connection errors in the logs

## Development Workflow

1. **Backend Development**:
   - Make changes to backend files
   - Server will restart automatically if using `npm run dev`
   - Test API endpoints using Postman or curl

2. **Frontend Development**:
   - Make changes to React components
   - Browser will refresh automatically
   - Check browser console for any errors

3. **Database Changes**:
   - MongoDB will automatically create collections when data is first inserted
   - Use MongoDB Compass or CLI to view/manage data

## Production Deployment

For production deployment:

1. **Backend**: Deploy to services like Heroku, Railway, or DigitalOcean
2. **Frontend**: Deploy to Vercel, Netlify, or similar
3. **Database**: Use MongoDB Atlas for production
4. **Environment Variables**: Set all production environment variables
5. **Domain Configuration**: Update CORS settings and callback URLs

## Next Steps

Once everything is connected and running:

1. **Explore the Features**:
   - User registration and login
   - Event creation (as employee/admin)
   - Ticket booking (as user)
   - Payment processing
   - Reports and analytics

2. **Customize the System**:
   - Modify the UI components
   - Add new event categories
   - Customize email templates
   - Add new features

3. **Configure M-Pesa** (for Kenyan users):
   - Register for M-Pesa API access
   - Update M-Pesa credentials in `.env`
   - Test payment integration

## Support

If you encounter any issues:
1. Check the troubleshooting section above
2. Verify all prerequisites are installed
3. Ensure all environment variables are set correctly
4. Check both backend and frontend terminal logs for errors

The system should now be fully connected and functional!
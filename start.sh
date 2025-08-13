#!/bin/bash

# Event Organizer System - Quick Start Script
echo "🎉 Starting Event Organizer System..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js from https://nodejs.org/"
    exit 1
fi

# Check if MongoDB is running (for local setup)
if ! pgrep -x "mongod" > /dev/null; then
    echo "⚠️  MongoDB is not running. Please start MongoDB or use MongoDB Atlas."
    echo "   For local MongoDB: sudo systemctl start mongod (Linux) or brew services start mongodb/brew/mongodb-community (macOS)"
fi

# Function to check if port is available
check_port() {
    if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
        echo "❌ Port $1 is already in use. Please free the port or change the configuration."
        return 1
    fi
    return 0
}

# Check if required ports are available
check_port 5000 || exit 1
check_port 3000 || exit 1

echo "📦 Installing dependencies..."

# Install backend dependencies
echo "Installing backend dependencies..."
cd backend
if [ ! -d "node_modules" ]; then
    npm install
fi

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "⚠️  Please update the .env file with your configuration before proceeding."
    echo "   Minimum required: MONGODB_URI and JWT_SECRET"
fi

# Start backend server in background
echo "🚀 Starting backend server..."
npm start &
BACKEND_PID=$!

# Wait for backend to start
sleep 5

# Check if backend is running
if curl -s http://localhost:5000/api/health > /dev/null; then
    echo "✅ Backend server is running on http://localhost:5000"
else
    echo "❌ Backend server failed to start. Check the logs above."
    kill $BACKEND_PID 2>/dev/null
    exit 1
fi

# Install frontend dependencies
echo "Installing frontend dependencies..."
cd ../frontend
if [ ! -d "node_modules" ]; then
    npm install
fi

# Start frontend server
echo "🚀 Starting frontend server..."
npm start &
FRONTEND_PID=$!

# Wait for frontend to start
sleep 10

echo ""
echo "🎉 Event Organizer System is now running!"
echo ""
echo "📱 Frontend: http://localhost:3000"
echo "🔧 Backend API: http://localhost:5000"
echo "📊 API Health: http://localhost:5000/api/health"
echo ""
echo "👤 Demo Login Credentials:"
echo "   Admin: admin@example.com / password123"
echo "   Employee: employee@example.com / password123"
echo "   User: user@example.com / password123"
echo ""
echo "Press Ctrl+C to stop both servers"

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping servers..."
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    echo "✅ Servers stopped"
    exit 0
}

# Set trap to cleanup on script exit
trap cleanup SIGINT SIGTERM

# Keep script running
wait
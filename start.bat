@echo off
echo 🎉 Starting Event Organizer System...

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed. Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo 📦 Installing dependencies...

REM Install backend dependencies
echo Installing backend dependencies...
cd backend
if not exist "node_modules" (
    call npm install
)

REM Check if .env file exists
if not exist ".env" (
    echo 📝 Creating .env file from template...
    copy .env.example .env
    echo ⚠️  Please update the .env file with your configuration before proceeding.
    echo    Minimum required: MONGODB_URI and JWT_SECRET
)

REM Start backend server
echo 🚀 Starting backend server...
start "Backend Server" cmd /k "npm start"

REM Wait for backend to start
timeout /t 5 /nobreak >nul

REM Install frontend dependencies
echo Installing frontend dependencies...
cd ..\frontend
if not exist "node_modules" (
    call npm install
)

REM Start frontend server
echo 🚀 Starting frontend server...
start "Frontend Server" cmd /k "npm start"

REM Wait for frontend to start
timeout /t 10 /nobreak >nul

echo.
echo 🎉 Event Organizer System is now running!
echo.
echo 📱 Frontend: http://localhost:3000
echo 🔧 Backend API: http://localhost:5000
echo 📊 API Health: http://localhost:5000/api/health
echo.
echo 👤 Demo Login Credentials:
echo    Admin: admin@example.com / password123
echo    Employee: employee@example.com / password123
echo    User: user@example.com / password123
echo.
echo Press any key to open the application in your browser...
pause >nul

REM Open browser
start http://localhost:3000

echo.
echo ✅ Application opened in browser
echo 📝 Check the separate terminal windows for server logs
echo 🛑 Close the terminal windows to stop the servers
pause
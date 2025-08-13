import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';

// Layout Components
import PublicLayout from './components/layouts/PublicLayout';
import DashboardLayout from './components/layouts/DashboardLayout';
import LoadingSpinner from './components/common/LoadingSpinner';

// Public Pages
import HomePage from './pages/public/HomePage';
import EventsPage from './pages/public/EventsPage';
import EventDetailsPage from './pages/public/EventDetailsPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';

// Dashboard Pages
import DashboardHome from './pages/dashboard/DashboardHome';
import ProfilePage from './pages/dashboard/ProfilePage';

// User Pages
import MyBookingsPage from './pages/user/MyBookingsPage';
import BookingDetailsPage from './pages/user/BookingDetailsPage';

// Employee Pages
import ManageEventsPage from './pages/employee/ManageEventsPage';
import CreateEventPage from './pages/employee/CreateEventPage';
import EditEventPage from './pages/employee/EditEventPage';
import EventBookingsPage from './pages/employee/EventBookingsPage';

// Admin Pages
import UsersManagementPage from './pages/admin/UsersManagementPage';
import ReportsPage from './pages/admin/ReportsPage';
import SystemSettingsPage from './pages/admin/SystemSettingsPage';

// Error Pages
import NotFoundPage from './pages/error/NotFoundPage';
import UnauthorizedPage from './pages/error/UnauthorizedPage';

// Create a client for React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

// Protected Route Component
const ProtectedRoute = ({ children, roles = [] }) => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (roles.length > 0 && !roles.includes(user?.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

// Public Route Component (redirect if authenticated)
const PublicRoute = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// App Routes Component
const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:id" element={<EventDetailsPage />} />
      </Route>

      {/* Auth Routes */}
      <Route path="/login" element={
        <PublicRoute>
          <LoginPage />
        </PublicRoute>
      } />
      <Route path="/register" element={
        <PublicRoute>
          <RegisterPage />
        </PublicRoute>
      } />
      <Route path="/forgot-password" element={
        <PublicRoute>
          <ForgotPasswordPage />
        </PublicRoute>
      } />
      <Route path="/reset-password/:token" element={
        <PublicRoute>
          <ResetPasswordPage />
        </PublicRoute>
      } />

      {/* Protected Dashboard Routes */}
      <Route path="/dashboard" element={
        <ProtectedRoute>
          <DashboardLayout />
        </ProtectedRoute>
      }>
        <Route index element={<DashboardHome />} />
        <Route path="profile" element={<ProfilePage />} />

        {/* User Routes */}
        <Route path="bookings" element={
          <ProtectedRoute roles={['user']}>
            <MyBookingsPage />
          </ProtectedRoute>
        } />
        <Route path="bookings/:id" element={
          <ProtectedRoute roles={['user']}>
            <BookingDetailsPage />
          </ProtectedRoute>
        } />

        {/* Employee Routes */}
        <Route path="events" element={
          <ProtectedRoute roles={['employee', 'admin']}>
            <ManageEventsPage />
          </ProtectedRoute>
        } />
        <Route path="events/create" element={
          <ProtectedRoute roles={['employee', 'admin']}>
            <CreateEventPage />
          </ProtectedRoute>
        } />
        <Route path="events/:id/edit" element={
          <ProtectedRoute roles={['employee', 'admin']}>
            <EditEventPage />
          </ProtectedRoute>
        } />
        <Route path="events/:id/bookings" element={
          <ProtectedRoute roles={['employee', 'admin']}>
            <EventBookingsPage />
          </ProtectedRoute>
        } />

        {/* Admin Routes */}
        <Route path="users" element={
          <ProtectedRoute roles={['admin']}>
            <UsersManagementPage />
          </ProtectedRoute>
        } />
        <Route path="reports" element={
          <ProtectedRoute roles={['admin', 'employee']}>
            <ReportsPage />
          </ProtectedRoute>
        } />
        <Route path="settings" element={
          <ProtectedRoute roles={['admin']}>
            <SystemSettingsPage />
          </ProtectedRoute>
        } />
      </Route>

      {/* Error Routes */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

// Main App Component
function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <div className="App">
            <AppRoutes />
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#363636',
                  color: '#fff',
                },
                success: {
                  duration: 3000,
                  iconTheme: {
                    primary: '#22c55e',
                    secondary: '#fff',
                  },
                },
                error: {
                  duration: 5000,
                  iconTheme: {
                    primary: '#ef4444',
                    secondary: '#fff',
                  },
                },
              }}
            />
          </div>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
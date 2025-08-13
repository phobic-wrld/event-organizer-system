import axios from 'axios';
import toast from 'react-hot-toast';

// Create axios instance
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    const message = error.response?.data?.message || error.message || 'An error occurred';
    
    // Handle specific error cases
    if (error.response?.status === 401) {
      // Unauthorized - clear token and redirect to login
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
      toast.error('Session expired. Please login again.');
    } else if (error.response?.status === 403) {
      toast.error('Access denied. You do not have permission to perform this action.');
    } else if (error.response?.status === 404) {
      toast.error('Resource not found.');
    } else if (error.response?.status >= 500) {
      toast.error('Server error. Please try again later.');
    } else {
      toast.error(message);
    }
    
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post(`/auth/reset-password/${token}`, { password }),
  getProfile: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/update-profile', data),
  changePassword: (data) => api.post('/auth/change-password', data),
};

// Users API
export const usersAPI = {
  getUsers: (params) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  updateUser: (id, data) => api.put(`/users/${id}`, data),
  deleteUser: (id) => api.delete(`/users/${id}`),
  activateUser: (id) => api.post(`/users/${id}/activate`),
  createEmployee: (data) => api.post('/users/create-employee', data),
  getUserStats: () => api.get('/users/stats/overview'),
};

// Events API
export const eventsAPI = {
  getEvents: (params) => api.get('/events', { params }),
  getEvent: (id) => api.get(`/events/${id}`),
  createEvent: (data) => api.post('/events', data),
  updateEvent: (id, data) => api.put(`/events/${id}`, data),
  deleteEvent: (id) => api.delete(`/events/${id}`),
  updateEventStatus: (id, status) => api.patch(`/events/${id}/status`, { status }),
  toggleFeatured: (id) => api.patch(`/events/${id}/featured`),
  getCategories: () => api.get('/events/categories/list'),
  getEventStats: () => api.get('/events/stats/overview'),
  getMyEvents: (params) => api.get('/events/my-events', { params }),
};

// Bookings API
export const bookingsAPI = {
  getBookings: (params) => api.get('/bookings', { params }),
  getBooking: (id) => api.get(`/bookings/${id}`),
  createBooking: (data) => api.post('/bookings', data),
  updateBookingStatus: (id, status, reason) => api.patch(`/bookings/${id}/status`, { status, cancellationReason: reason }),
  checkinAttendee: (id) => api.post(`/bookings/${id}/checkin`),
  getEventBookings: (eventId, params) => api.get(`/bookings/event/${eventId}`, { params }),
  getBookingStats: () => api.get('/bookings/stats/overview'),
  getMyBookings: (params) => api.get('/bookings/my-bookings', { params }),
};

// Payments API
export const paymentsAPI = {
  initiateMpesaPayment: (data) => api.post('/payments/mpesa/initiate', data),
  getPaymentStatus: (transactionId) => api.get(`/payments/status/${transactionId}`),
  getPayments: (params) => api.get('/payments', { params }),
  refundPayment: (id, data) => api.post(`/payments/${id}/refund`, data),
  getPaymentStats: () => api.get('/payments/stats/overview'),
};

// Reports API
export const reportsAPI = {
  getDashboard: () => api.get('/reports/dashboard'),
  getRevenueReport: (params) => api.get('/reports/revenue', { params }),
  getEventsReport: (params) => api.get('/reports/events', { params }),
  getBookingsReport: (params) => api.get('/reports/bookings', { params }),
  getUsersReport: (params) => api.get('/reports/users', { params }),
  exportReport: (type, params) => api.get(`/reports/export/${type}`, { 
    params,
    responseType: 'blob'
  }),
};

// Utility functions
export const handleApiError = (error) => {
  const message = error.response?.data?.message || error.message || 'An error occurred';
  console.error('API Error:', error);
  return message;
};

export const downloadFile = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

// Helper function to format API responses
export const formatApiResponse = (response) => {
  return {
    success: response.data.success,
    data: response.data.data,
    message: response.data.message,
  };
};

// Helper function to handle file uploads
export const uploadFile = async (file, endpoint) => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await api.post(endpoint, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return response.data;
};

export default api;
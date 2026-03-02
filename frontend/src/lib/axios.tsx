import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3000',
});

// Add token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Check every response for token invalidation
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const message = error.response?.data?.message;
      
      // Check if password was changed
      if (message === 'Password was changed. Please login again.') {
        // Clear token
        localStorage.removeItem('access_token');
        
        // Show alert
        alert('Your password was changed. Please login again.');
        
        // Redirect to login
        window.location.href = '/auth/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;

// ============================================================================
// EXISTING CODE (Keep this)
// ============================================================================

export async function apiRequest(url: string, options: RequestInit = {}) {
  const token = localStorage.getItem('access_token');
  
  const response = await fetch(`http://localhost:3000${url}`, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  // Check for token invalidation
  if (response.status === 401) {
    const data = await response.json();
    
    if (data.message === 'Password was changed. Please login again.') {
      localStorage.removeItem('access_token');
      alert('Your password was changed. Please login again.');
      window.location.href = '/auth/login';
      throw new Error('Token invalidated');
    }
  }

  return response;
}

// ============================================================================
// NEW ML PREDICTION FUNCTIONS (Add these)
// ============================================================================

/**
 * Predict UI Quality using ML Service
 * @param files - Array of image files to analyze
 * @returns Prediction results with scores and feedback
 */
export async function predictUIQuality(files: File[]) {
  const token = localStorage.getItem('access_token');
  
  if (!token) {
    throw new Error('You must be logged in to use this feature');
  }

  // Create FormData for file upload
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('images', file);
  });

  try {
    const response = await fetch('http://localhost:3000/ml/predict', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        // Note: Don't set Content-Type for FormData, browser sets it automatically
      },
      body: formData,
    });

    // Check for auth errors
    if (response.status === 401) {
      const data = await response.json();
      if (data.message === 'Password was changed. Please login again.') {
        localStorage.removeItem('access_token');
        alert('Your password was changed. Please login again.');
        window.location.href = '/auth/login';
        throw new Error('Token invalidated');
      }
      throw new Error('Unauthorized. Please login again.');
    }

    // Check for other errors
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Prediction failed');
    }

    const result = await response.json();
    return result;

  } catch (error: any) {
    console.error('Prediction error:', error);
    
    if (error.message === 'Token invalidated') {
      throw error;
    }
    
    if (error.message?.includes('Failed to fetch')) {
      throw new Error('Cannot connect to server. Please check if backend is running.');
    }
    
    throw new Error(error.message || 'Failed to predict UI quality');
  }
}

/**
 * Check ML Service Health
 * @returns Health status of ML service
 */
export async function checkMLHealth() {
  const token = localStorage.getItem('access_token');
  
  try {
    const response = await fetch('http://localhost:3000/ml/health', {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error('ML service is offline');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Health check failed:', error);
    throw new Error('ML service is not available');
  }
}

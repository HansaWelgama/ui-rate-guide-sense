// ============================================================================
// EXISTING CODE (Keep unchanged)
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
// UPDATED: predictUIQuality — now accepts s3Keys from Lambda upload
// ============================================================================

export async function predictUIQuality(s3Keys: string[]) {
  const token = localStorage.getItem('access_token');

  if (!token) {
    throw new Error('You must be logged in to use this feature');
  }

  try {
    const response = await fetch('http://localhost:3000/ml/predict-s3', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ s3_keys: s3Keys }),
    });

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

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Prediction failed');
    }

    return await response.json();

  } catch (error: any) {
    console.error('Prediction error:', error);
    if (error.message === 'Token invalidated') throw error;
    if (error.message?.includes('Failed to fetch')) {
      throw new Error('Cannot connect to server. Please check if backend is running.');
    }
    throw new Error(error.message || 'Failed to predict UI quality');
  }
}

// ============================================================================
// KEEP: checkMLHealth (unchanged)
// ============================================================================

export async function checkMLHealth() {
  const token = localStorage.getItem('access_token');

  try {
    const response = await fetch('http://localhost:3000/ml/health', {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (!response.ok) throw new Error('ML service is offline');
    return await response.json();

  } catch (error) {
    console.error('Health check failed:', error);
    throw new Error('ML service is not available');
  }
}

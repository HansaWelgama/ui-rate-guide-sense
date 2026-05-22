// ============================================================================
// CONFIG
// ============================================================================

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

// ============================================================================
// TYPES
// ============================================================================

export interface AppMetadata {
  name?:          string;
  category?:      string;
  type?:          'Free' | 'Paid';
  price?:         string;
  contentRating?: string;
  shortDesc?:     string;
  sizeMb?:        string;
  installs?:      string;
}

export interface MLResult {
  predictedRating:          number;
  quality_label:            string;
  confidence:               number;
  quality_probabilities:    { Bad: number; Medium: number; Good: number };
  n_elements:               number;
  feedback:                 string[];
  image_scores:             number[];
  image_labels:             string[];
  image_confidences:        number[];
  image_n_elements:         number[];
  image_element_breakdowns: Record<string, number>[];
  annotated_image_urls:     (string | null)[];
  gradcam_urls:             (string | null)[];
  shap_urls:                (string | null)[];
  shap_top_factors:         ShapFactor[][];
}

export interface ShapFactor {
  feature:    string;
  shap_value: number;
  direction:  'positive' | 'negative';
}

// ============================================================================
// HELPERS
// ============================================================================

function getToken(): string | null {
  return localStorage.getItem('access_token');
}

function handle401(data: any): never {
  if (data?.message === 'Password was changed. Please login again.') {
    localStorage.removeItem('access_token');
    alert('Your password was changed. Please login again.');
    window.location.href = '/auth/login';
    throw new Error('Token invalidated');
  }
  throw new Error('Unauthorized. Please login again.');
}

function handleNetworkError(error: any, context: string): never {
  console.error(`❌ ${context}:`, error);
  if (error.message === 'Token invalidated') throw error;
  if (error.message === 'Unauthorized. Please login again.') throw error;
  
  //  BETTER MESSAGES
  if (error.name === 'AbortError') {
    throw new Error('Request cancelled. Please try again.');
  }
  if (error.message?.includes('Failed to fetch')) {
    throw new Error('Cannot connect to server. Please check if backend is running.');
  }
  throw new Error(error.message || `${context} failed`);
}

// ============================================================================
// apiRequest
// ============================================================================

export async function apiRequest(url: string, options: RequestInit = {}) {
  const token = getToken();

  const response = await fetch(`${BASE_URL}${url}`, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (response.status === 401) {
    const data = await response.json();
    handle401(data);
  }

  return response;
}

// ============================================================================
// predictUIQuality
// ============================================================================

export async function predictUIQuality(
  s3Keys: string[],
  metadata?: AppMetadata,
): Promise<MLResult> {
  const token = getToken();

  if (!token) throw new Error('You must be logged in to use this feature');
  if (!Array.isArray(s3Keys) || s3Keys.length === 0)
    throw new Error('No S3 keys provided for prediction');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 900000);
  try {
    const response = await fetch(`${BASE_URL}/ml/predict-s3`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        s3_keys:  s3Keys,
        metadata: metadata ?? {},
      }),
      signal: controller.signal
    });

    if (response.status === 401) { const d = await response.json(); handle401(d); }
    if (response.status === 504) throw new Error('ML service timed out. Please try again.');
    if (response.status === 503) throw new Error('ML service is not running. Please start the Flask server.');

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || errorData.error || 'Prediction failed');
    }

    const result: MLResult = await response.json();

    if (result.predictedRating === undefined || !result.image_scores) {
      console.warn('⚠️ Unexpected ML response shape:', result);
      throw new Error('ML service returned an unexpected response. Please try again.');
    }

    if (!result.gradcam_urls) console.warn('⚠️ gradcam_urls missing from response');
    if (!result.shap_urls)    console.warn('⚠️ shap_urls missing from response');

    return result;

  } catch (error: any) {
    //  BETTER TIMEOUT MESSAGE
    if (error.name === 'AbortError') {
      throw new Error(
        'ML prediction is taking longer than 5 minutes (YOLO + Grad-CAM + SHAP). ' +
        'Try with 1-2 screenshots first or check Flask ML service logs.'
      );
    }
    handleNetworkError(error, 'Prediction');
  } finally {
    clearTimeout(timeoutId); //  CLEANUP
  }
}

// ============================================================================
// checkMLHealth
// ============================================================================

export async function checkMLHealth() {
  const token = getToken();

  try {
    const response = await fetch(`${BASE_URL}/ml/health`, {
      headers: { 'Authorization': `Bearer ${token ?? ''}` },
    });
    if (!response.ok) throw new Error('ML service is offline');
    return await response.json();

  } catch (error: any) {
    console.error('Health check failed:', error);
    if (error.message?.includes('Failed to fetch'))
      throw new Error('Cannot reach backend. Please check if the server is running.');
    throw new Error('ML service is not available');
  }
}

// ============================================================================
//  saveAppMetadata - Save metadata + s3Keys to MySQL BEFORE ML runs
// ============================================================================

export async function saveAppMetadata(data: {
  appName:       string;
  category:      string;
  type:          string;
  price:         string;
  contentRating: string;
  shortDesc:     string;
  sizeMb:        string;
  installs:      string;
  s3Keys:        string[];
}): Promise<{ metadataId: string }> {
  const token = getToken();                              //  use getToken() helper

  const res = await fetch(`${BASE_URL}/predictions/metadata`, {  //  fixed URL
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });

  if (res.status === 401) {
    const d = await res.json();
    handle401(d);
  }

  if (!res.ok) throw new Error("Failed to save metadata");
  return res.json();
}

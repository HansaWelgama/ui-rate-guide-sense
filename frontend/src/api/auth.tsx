import { api } from "./client";

export const registerUser = (payload: {
  name: string;
  email: string;
  password: string;
}) => {
  return api.post("/auth/register", payload);
};

export const loginUser = async (payload: { 
  email: string; 
  password: string;
}) => {
  const response = await api.post("/auth/login", payload);
  
  if (response.data.access_token) {
    localStorage.setItem("access_token", response.data.access_token);
    localStorage.setItem("user", JSON.stringify(response.data.user));
  }
  
  return response;
};

export const logoutUser = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("user");
};

export const getCurrentUser = () => {
  const token = localStorage.getItem("access_token");
  const user = localStorage.getItem("user");
  
  if (!token || !user) return null;
  
  try {
    return JSON.parse(user);
  } catch {
    return null;
  }
};

// ✅ Forgot password functions
export const sendOtp = async (email: string) => {
  return api.post('/auth/forgot-password/send-otp', { email });
};

export const verifyOtp = async (email: string, otp: string) => {
  return api.post('/auth/forgot-password/verify-otp', { email, otp });
};

export const resetPassword = async (token: string, newPassword: string) => {
  return api.post('/auth/forgot-password/reset', { token, newPassword });
};

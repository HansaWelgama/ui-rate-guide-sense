import { useEffect, type ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Don't check token on auth pages
    if (location.pathname.startsWith('/auth')) {
      return;
    }

    // Check token every 30 seconds
    const interval = setInterval(async () => {
      const token = localStorage.getItem('access_token');
      if (!token) return;

      try {
        const res = await fetch('http://localhost:3000/auth/me', {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.status === 401) {
          const data = await res.json();
          if (data.message === 'Password was changed. Please login again.') {
            localStorage.removeItem('access_token');
            alert('Your password was changed in another tab. Please login again.');
            navigate('/auth/sign-in');
          }
        }
      } catch (error) {
        console.error('Token check failed:', error);
      }
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [navigate, location.pathname]);

  return <>{children}</>;
}

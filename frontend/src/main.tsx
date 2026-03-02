import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { AuthProvider } from './contexts/AuthContext';  // This should work now

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>    {/* ADD THIS */}
        <App />
      </AuthProvider>   {/* ADD THIS */}
    </BrowserRouter>
  </React.StrictMode>
);

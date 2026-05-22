import { Routes, Route, Navigate } from "react-router-dom";

import Auth from "./pages/Auth";
import SignIn from "./pages/Sign-in";
import SignUp from "./pages/Sign-up";
import ForgotPassword from "./pages/Forgot-password";

import DashboardLayout from "./pages/DashboardLayout";
import PredictPage from "./pages/PredictPage";
import ResultsPage from "./pages/ResultsPage";
import HistoryPage from "./pages/HistoryPage";
import AboutPage from "./pages/AboutPage";


export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/auth/sign-in" replace />} />

      <Route path="/auth" element={<Auth />}>
        <Route index element={<Navigate to="sign-in" replace />} />
        <Route path="sign-in" element={<SignIn />} />
        <Route path="sign-up" element={<SignUp />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
      </Route>

      <Route path="/dashboard" element={<DashboardLayout />}>
        <Route index element={<PredictPage />} />
        <Route path="results/:runId" element={<ResultsPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="about" element={<AboutPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/auth/sign-in" replace />} />
    </Routes>
  );
}

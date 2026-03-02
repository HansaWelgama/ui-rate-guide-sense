import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { sendOtp, verifyOtp, resetPassword } from "@/api/auth";

export default function ForgotPassword() {
  const navigate = useNavigate();
  
  const [step, setStep] = useState<'email' | 'otp' | 'password'>('email');
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const canSend = useMemo(() => email.trim().length >= 4, [email]);
  const canVerify = useMemo(() => otp.length === 4, [otp]);
  const canReset = useMemo(() => 
    newPassword.length >= 6 && newPassword === confirmPassword, 
    [newPassword, confirmPassword]
  );

  // Step 1: Send OTP
  async function onSendOtp() {
    setSending(true);
    setErr(null);
    setInfo(null);

    try {
      const response = await sendOtp(email);
      
      setStep('otp');
      setOtp("");
      setInfo("OTP sent! Check console for development.");
      
      // ⚠️ Development only: Show OTP in console
      if (response.data.otp) {
        console.log('🔐 OTP:', response.data.otp);
      }
    } catch (e: any) {
      setErr(e?.response?.data?.message || "Could not send OTP. Try again.");
    } finally {
      setSending(false);
    }
  }

  // Step 2: Verify OTP
  async function onVerifyOtp() {
    setVerifying(true);
    setErr(null);
    setInfo(null);

    try {
      const response = await verifyOtp(email, otp);
      
      setResetToken(response.data.resetToken);
      setStep('password');
      setInfo("OTP verified! Now set your new password.");
    } catch (e: any) {
      setErr(e?.response?.data?.message || "Invalid OTP. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  // Step 3: Reset Password
  async function onResetPassword() {
    if (newPassword !== confirmPassword) {
      setErr("Passwords don't match");
      return;
    }

    if (newPassword.length < 6) {
      setErr("Password must be at least 6 characters");
      return;
    }

    setResetting(true);
    setErr(null);
    setInfo(null);

    try {
      await resetPassword(resetToken, newPassword);
      
      setInfo("Password reset successful! Redirecting to login...");
      setTimeout(() => navigate("/auth/sign-in"), 2000);
    } catch (e: any) {
      setErr(e?.response?.data?.message || "Failed to reset password.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="max-w-sm">
      <h1
        className="text-5xl font-extrabold leading-none tracking-tight"
        style={{ color: "var(--text-heading)" }}
      >
        FORGOT
        <br />
        PASSWORD?
      </h1>

      <p className="mt-3 text-sm" style={{ color: "var(--text-muted)" }}>
        {step === 'email' && "Enter your email to receive a 4-digit OTP"}
        {step === 'otp' && "Enter the OTP sent to your email"}
        {step === 'password' && "Create your new password"}
      </p>

      {err && (
        <p className="mt-4 rounded-md bg-red-500/10 p-3 text-sm text-red-500">
          {err}
        </p>
      )}

      {info && (
        <p className="mt-4 rounded-md bg-green-500/10 p-3 text-sm text-green-500">
          {info}
        </p>
      )}

      <div className="mt-10 space-y-5">
        {/* Step 1: Email */}
        {step === 'email' && (
          <>
            <div className="space-y-2">
              <Label className="text-xs" style={{ color: "var(--text-muted)" }}>
                Email Address
              </Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11"
                style={{
                  backgroundColor: "var(--input-bg)",
                  borderColor: "var(--input-border)",
                }}
                placeholder="himanwelgama@gmail.com"
                disabled={sending}
              />
            </div>

            <Button
              onClick={onSendOtp}
              disabled={!canSend || sending}
              className="h-11 w-full"
              style={{ backgroundColor: "var(--btn-bg)", color: "var(--btn-text)" }}
            >
              {sending ? "SENDING..." : "SEND OTP"}
            </Button>
          </>
        )}

        {/* Step 2: OTP */}
        {step === 'otp' && (
          <>
            <div className="space-y-2">
              <Label className="text-xs" style={{ color: "var(--text-muted)" }}>
                Enter 4-Digit OTP
              </Label>
              <div className="flex justify-center">
                <InputOTP
                  maxLength={4}
                  pattern={REGEXP_ONLY_DIGITS}
                  value={otp}
                  onChange={setOtp}
                  disabled={verifying}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
            </div>

            <Button
              onClick={onVerifyOtp}
              disabled={!canVerify || verifying}
              className="h-11 w-full"
              style={{ backgroundColor: "var(--btn-bg)", color: "var(--btn-text)" }}
            >
              {verifying ? "VERIFYING..." : "VERIFY OTP"}
            </Button>

            <Button
              onClick={() => setStep('email')}
              variant="ghost"
              className="h-11 w-full"
            >
              Change Email
            </Button>
          </>
        )}

        {/* Step 3: New Password */}
        {step === 'password' && (
          <>
            <div className="space-y-2">
              <Label className="text-xs" style={{ color: "var(--text-muted)" }}>
                New Password
              </Label>
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-11 pr-20"
                  style={{
                    backgroundColor: "var(--input-bg)",
                    borderColor: "var(--input-border)",
                  }}
                  placeholder="••••••••"
                  disabled={resetting}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs" style={{ color: "var(--text-muted)" }}>
                Confirm Password
              </Label>
              <Input
                type={showPw ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-11"
                style={{
                  backgroundColor: "var(--input-bg)",
                  borderColor: "var(--input-border)",
                }}
                placeholder="••••••••"
                disabled={resetting}
              />
            </div>

            <Button
              onClick={onResetPassword}
              disabled={!canReset || resetting}
              className="h-11 w-full"
              style={{ backgroundColor: "var(--btn-bg)", color: "var(--btn-text)" }}
            >
              {resetting ? "RESETTING..." : "RESET PASSWORD"}
            </Button>
          </>
        )}

        <p className="pt-2 text-center text-xs" style={{ color: "var(--text-muted)" }}>
          <Link
            to="/auth/sign-in"
            className="underline"
            style={{ color: "var(--text-heading)" }}
          >
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

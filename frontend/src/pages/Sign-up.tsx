import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignUp() {
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSignUp = async () => {
    if (!name || !email || !password) {
      alert("Please fill all fields");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        alert("Account created successfully!");
        navigate("/auth/sign-in");
        return;
      }

      alert(data?.message ?? "Failed to create account");
    } catch (error) {
      console.error("Sign up error:", error);
      alert("Failed to create account. Make sure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm">
      <h1
        className="text-5xl font-extrabold leading-none tracking-tight"
        style={{ color: "var(--text-heading)" }}
      >
        CREATE
        <br />
        ACCOUNT
      </h1>

      <p className="mt-3 text-sm" style={{ color: "var(--text-muted)" }}>
        Let's get started!
      </p>

      <div className="mt-10 space-y-5">
        <div className="space-y-2">
          <Label className="text-xs" style={{ color: "var(--text-muted)" }} htmlFor="name">
            Name
          </Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 text-zinc-50 placeholder:text-zinc-400/60 focus-visible:ring-0"
            style={{ backgroundColor: "var(--input-bg)", borderColor: "var(--input-border)" }}
            placeholder="example: himan welgama"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs" style={{ color: "var(--text-muted)" }} htmlFor="email">
            Email Address
          </Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 text-zinc-50 placeholder:text-zinc-400/60 focus-visible:ring-0"
            style={{ backgroundColor: "var(--input-bg)", borderColor: "var(--input-border)" }}
            placeholder="example: himanwelgama@gmail.com"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs" style={{ color: "var(--text-muted)" }} htmlFor="password">
            Password
          </Label>

          <div className="relative">
            <Input
              id="password"
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 pr-20 text-zinc-50 placeholder:text-zinc-400/60 focus-visible:ring-0"
              style={{ backgroundColor: "var(--input-bg)", borderColor: "var(--input-border)" }}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-3 py-1 text-xs hover:bg-white/10"
              style={{ color: "var(--text-muted)" }}
            >
              {showPw ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <Button
          type="button"
          onClick={handleSignUp}
          disabled={loading}
          className="h-11 w-full hover:opacity-90 disabled:opacity-60"
          style={{ backgroundColor: "var(--btn-bg)", color: "var(--btn-text)" }}
        >
          {loading ? "CREATING ACCOUNT..." : "SIGN UP"}
        </Button>

        <p className="pt-6 text-xs" style={{ color: "var(--text-muted)" }}>
          Already have an account?{" "}
          <Link
            className="underline underline-offset-4"
            style={{ color: "var(--text-heading)" }}
            to="/auth/sign-in"
          >
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}

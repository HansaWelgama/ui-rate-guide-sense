import { Outlet } from "react-router-dom";
import officeImage from "@/assets/background.png";
import logo from "@/assets/logo3.png";
/*initial*/
export default function Auth() {
  return (
    <div className="min-h-screen w-full" style={{ backgroundColor: "var(--app-bg)", color: "var(--text-body)" }}>
      <div className="grid min-h-screen w-full grid-cols-1 md:grid-cols-[1.7fr_2.3fr]">
        <div className="relative overflow-hidden" style={{ backgroundColor: "var(--app-bg)" }}>
          <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "var(--auth-left-gradient)" }} />
          <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "var(--auth-overlay-gradient)" }} />

          <div className="relative z-10 flex items-start justify-between px-6 pt-6 md:px-10 md:pt-8">
            <div className="flex items-center gap-3">
              <div
                className="grid h-52 w-52 place-items-center overflow-hidden rounded-2xl"
                style={{ backgroundColor: "#08020A" }}
              >
                <img src={logo} alt="UIRateGuideSense logo" className="h-full w-full object-contain p-4" />
              </div>

              <div className="leading-tight">
                <div className="text-xl font-semibold tracking-wide" style={{ color: "var(--text-body)" }}>
                  UIRateGuideSense
                </div>
                <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Authentication
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex min-h-screen items-center justify-center px-6 pb-12 md:px-10">
            <div
              className="w-full max-w-md rounded-2xl border p-6 backdrop-blur-xl md:p-7"
              style={{
                borderColor: "rgba(255, 255, 255, 0.10)",
                backgroundColor: "rgba(255, 255, 255, 0.06)",
                boxShadow: "var(--auth-shadow)",
              }}
            >
              <Outlet />
            </div>
          </div>
        </div>

        <div className="relative hidden md:block">
          <img className="absolute inset-0 h-full w-full object-cover object-center" src={officeImage} alt="Office" />
          <div className="absolute inset-0 bg-black/20" />
        </div>
      </div>
    </div>
  );
}

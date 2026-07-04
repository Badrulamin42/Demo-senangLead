"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { hasValidSession, login, requestPasswordReset, resetPassword, verifyLoginOtp } from "../lib/api";
import { useToast } from "../lib/toast";
import { useWorkspaceSettings } from "../lib/workspace-settings";

const darkLogoThemes = new Set([
  "arsenal",
  "dark",
  "synthwave",
  "halloween",
  "forest",
  "black",
  "luxury",
  "dracula",
  "business",
  "night",
  "coffee",
  "dim",
  "abyss",
  "sunset"
]);

const REMEMBERED_EMAIL_KEY = "senanglead-remembered-email";
const DEFAULT_MOCK_EMAIL = "mock.user@senanglead.local";
const DEFAULT_MOCK_PASSWORD = "mock";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const general = useWorkspaceSettings();
  const [email, setEmail] = useState(DEFAULT_MOCK_EMAIL);
  const [password, setPassword] = useState(DEFAULT_MOCK_PASSWORD);
  const [rememberMe, setRememberMe] = useState(false);
  const [otp, setOtp] = useState("");
  const [phoneMasked, setPhoneMasked] = useState("");
  const [mode, setMode] = useState<"login" | "verify" | "forgot" | "reset">("login");
  const [loading, setLoading] = useState(false);
  const [nextPath, setNextPath] = useState("");
  const formLogoSrc = darkLogoThemes.has(general.theme)
    ? "/images/senangLead%20logo%20white.png"
    : "/images/senangLead%20logo%20with%20text.png";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next");
    const reason = params.get("reason");
    const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : "";
    setNextPath(safeNext);

    if (hasValidSession()) {
      router.replace(safeNext || general.defaultLandingPage || "/dashboard");
      return;
    }

    if (reason === "expired") {
      toast.info("Session expired. Please sign in again");
    }

    localStorage.removeItem(REMEMBERED_EMAIL_KEY);
  }, []);

  function persistRememberedEmail() {
    const trimmedEmail = email.trim();
    if (rememberMe && trimmedEmail) {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
    } else {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        const result = await login(email, password);
        if ("requiresOtp" in result) {
          persistRememberedEmail();
          setPhoneMasked(result.phoneMasked);
          setMode("verify");
          toast.info(`OTP sent to WhatsApp ${result.phoneMasked}`);
          return;
        }
        persistRememberedEmail();
        toast.success("Signed in successfully");
        router.push(nextPath || general.defaultLandingPage || "/dashboard");
      } else if (mode === "verify") {
        await verifyLoginOtp(email, otp);
        persistRememberedEmail();
        toast.success("Phone verified. Signed in successfully");
        router.push(nextPath || general.defaultLandingPage || "/dashboard");
      } else if (mode === "forgot") {
        const result = await requestPasswordReset(email);
        setPhoneMasked(result.phoneMasked ?? "");
        setMode("reset");
        toast.info(result.phoneMasked ? `Reset OTP sent to WhatsApp ${result.phoneMasked}` : "If the account exists, an OTP has been sent");
      } else {
        await resetPassword(email, otp, password);
        setMode("login");
        setOtp("");
        toast.success("Password reset. Please sign in");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-base-200 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <section className="relative hidden overflow-hidden border-r border-base-300 bg-base-100 p-10 lg:flex lg:flex-col lg:justify-between">
        <img className="absolute inset-0 size-full object-cover" src="/images/loginhero.jpg" alt="" />
        <div className="absolute inset-0 bg-neutral/65" />
        <div className="relative z-10 flex items-center gap-3">
  
          <div>
            <img className="h-15 w-auto object-contain" src="/images/senangLead%20logo%20white.png" alt={general.workspaceName} />
            <p className="text-sm text-neutral-content/75">{general.region} CRM workspace</p>
          </div>
        </div>
        <div className="relative z-10">
          <div className="badge badge-primary badge-outline mb-4 gap-2">
            <Sparkles size={14} />
            Lead routing workspace
          </div>
          <h1 className="max-w-xl text-4xl font-semibold leading-tight text-neutral-content">Manage teams, inbound leads, and agent assignments from one calm place.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-neutral-content/75">Built with latest technologies.</p>
        </div>
        <div className="relative z-10 rounded-box border border-white/15 bg-neutral-content/10 p-4 text-neutral-content backdrop-blur">
          <div className="flex items-center gap-3">
            <ShieldCheck className="text-success" />
            <div>
              <p className="font-medium">Role based access</p>
              <p className="text-sm text-neutral-content/70">Admins and managers route leads to agents.</p>
            </div>
          </div>
        </div>
      </section>
      <section className="flex items-center justify-center p-4">
        <div className="card w-full max-w-md border border-base-300 bg-base-100 shadow-sm">
          <form className="card-body gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col items-center gap-2 text-center lg:hidden">
              <img className="h-14 w-auto object-contain" src={formLogoSrc} alt={general.workspaceName} />
            </div>
            <h2 className="card-title text-3xl">{mode === "forgot" || mode === "reset" ? "Reset password" : mode === "verify" ? "Verify WhatsApp" : "Welcome back"}</h2>
            <p className="text-sm text-base-content/60">
              {mode === "verify" ? `Enter the OTP sent to ${phoneMasked}.` : mode === "reset" ? `Enter the reset OTP${phoneMasked ? ` sent to ${phoneMasked}` : ""}.` : `Sign in to your ${general.workspaceName} workspace.`}
            </p>
            <label className="mt-2 grid gap-1.5">
              <span className="text-sm font-medium text-base-content/80">Email</span>
              <input className="input input-bordered w-full" type="email" placeholder={DEFAULT_MOCK_EMAIL} value={email} disabled={mode === "verify"} onChange={(event) => setEmail(event.target.value)} />
            </label>
            {mode === "verify" || mode === "reset" ? (
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-base-content/80">OTP</span>
                <input className="input input-bordered w-full tracking-[0.35em]" inputMode="numeric" maxLength={6} placeholder="000000" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} />
              </label>
            ) : null}
            {mode !== "forgot" ? (
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-base-content/80">{mode === "reset" ? "New password" : "Password"}</span>
                <input className="input input-bordered w-full" type="password" placeholder={mode === "reset" ? "New password" : "Password"} value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
            ) : null}
            {mode === "login" ? (
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-box border border-base-300 bg-base-200/50 px-3 py-2">
                <span className="text-sm font-medium text-base-content/75">Remember my email</span>
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-sm"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
              </label>
            ) : null}
            <button type="submit" className="btn btn-primary mt-2" disabled={loading}>
              {loading ? <span className="loading loading-spinner loading-sm" /> : null}
              {mode === "verify" ? "Verify & Enter" : mode === "forgot" ? "Send Reset OTP" : mode === "reset" ? "Reset Password" : "Enter Dashboard"}
              <ArrowRight size={18} />
            </button>
            <div className="flex flex-wrap justify-center gap-2">
              {mode === "login" ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("forgot")}>Forgot password?</button>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMode("login"); setOtp(""); }}>Back to login</button>
              )}
              {/* <Link href="/dashboard" className="btn btn-ghost btn-sm">View dashboard shell</Link> */}
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useAuth, type AuthView } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { ArrowLeftIcon, LogoMark, MailIcon, UserIcon, XIcon } from "./icons";

// Log in / sign up modal. Same flow as the big short-video apps: pick a method, then a short form.
// Methods: email + password, a one-time login link by email, and Google.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function MethodButton({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="relative flex h-12 w-full items-center justify-center rounded-xl border border-line bg-bg text-[15px] font-semibold transition hover:bg-surface">
      <span className="absolute left-4 grid place-items-center">{icon}</span>
      {children}
    </button>
  );
}

const field = "h-12 w-full rounded-xl border border-line bg-surface px-4 text-[15px] outline-none transition placeholder:text-muted focus:border-coral";

const PASSWORD_RULE = "Use 8+ characters with letters and numbers.";
const strongEnough = (p: string) => p.length >= 8 && /[a-zA-Z]/.test(p) && /\d/.test(p);

export default function AuthModal() {
  const { modal, openLogin, closeLogin } = useAuth();
  const dialog = useDialogFocus<HTMLDivElement>(modal !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [step, setStep] = useState(0); // sign up: 0 birthday, 1 email + password, 2 username
  const [birth, setBirth] = useState({ m: "", d: "", y: "" });
  const [username, setUsername] = useState("");

  // Start each view of the modal clean (adjusting state while rendering, as React suggests,
  // instead of an effect that renders twice).
  const [shownModal, setShownModal] = useState(modal);
  if (shownModal !== modal) {
    setShownModal(modal);
    setError(""); setNotice(""); setBusy(false);
    if (modal === "signup") setStep(0);
  }

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeLogin();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, closeLogin]);

  if (!modal) return null;

  const go = (v: AuthView) => { setError(""); setNotice(""); openLogin(v); };
  const redirectTo = typeof window !== "undefined" ? window.location.origin : undefined;

  const run = async (fn: () => Promise<void>) => {
    if (!supabase) { setError("Sign-in isn't connected yet. Add the Supabase keys to the site's environment variables."); return; }
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  };

  const saveNewPassword = (e: FormEvent) => { e.preventDefault(); run(async () => {
    if (!strongEnough(password)) throw new Error(PASSWORD_RULE);
    const { error } = await supabase!.auth.updateUser({ password });
    if (error) throw new Error(error.message);
    setPassword("");
    setNotice("Your new password is saved, and you're logged in.");
  }); };

  const google = () => run(async () => {
    const { error } = await supabase!.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) throw new Error(error.message.includes("not enabled") ? "Google sign-in isn't turned on for this project yet." : error.message);
  });

  const loginEmail = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message === "Invalid login credentials" ? "Incorrect email or password." : error.message.includes("confirmed") ? "Confirm your email first: open the link we sent you." : error.message);
  }); };

  const forgot = () => run(async () => {
    if (!email.trim()) throw new Error("Enter your email first.");
    const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) throw new Error(error.message);
    setNotice(`We sent a password reset link to ${email.trim()}.`);
  });

  const sendLink = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await supabase!.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
    if (error) throw new Error(error.message);
    setNotice(`Check ${email.trim()}: we sent you a link to log in.`);
  }); };

  const age = () => {
    const { m, d, y } = birth;
    if (!m || !d || !y) return -1;
    const b = new Date(Number(y), MONTHS.indexOf(m), Number(d));
    const now = new Date();
    let a = now.getFullYear() - b.getFullYear();
    if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) a--;
    return a;
  };

  const nextBirthday = (e: FormEvent) => {
    e.preventDefault();
    const a = age();
    if (a < 0) return setError("Enter your full birthday.");
    if (a < 13) return setError("Sorry, you need to be at least 13 to use Clip Studio.");
    setError(""); setStep(1);
  };

  const nextEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!strongEnough(password)) return setError(PASSWORD_RULE);
    setError("");
    if (!username) setUsername(email.split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 24));
    setStep(2);
  };

  const signUp = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const u = username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(u)) throw new Error("Usernames are 3–24 characters: letters, numbers, _ or .");
    const { data: taken } = await supabase!.from("profiles").select("id").eq("username", u).maybeSingle();
    if (taken) throw new Error("That username is taken. Try another one.");
    const { data, error } = await supabase!.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: redirectTo, data: { username: u, display_name: u } },
    });
    if (error) throw new Error(error.message.includes("registered") ? "An account with this email already exists. Log in instead." : error.message);
    if (!data.session) setNotice(`Almost done! We sent a confirmation link to ${email.trim()}. Open it to finish signing up.`);
  }); };

  const isSignup = modal === "signup";
  const isReset = modal === "newPassword";
  const title = isSignup ? "Sign up for Clip Studio" : modal === "methods" ? "Log in to Clip Studio" : modal === "link" ? "Log in with a link" : isReset ? "Choose a new password" : "Log in";
  const back = modal !== "methods" && !isReset && !(isSignup && step === 0) ? () => (isSignup ? setStep((s) => s - 1) : go("methods")) : null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center p-4">
      <button aria-label="Close" onClick={closeLogin} className="fade-in absolute inset-0 bg-black/60" />
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="outline-none sheet-up relative flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-3xl bg-bg text-fg shadow-2xl">
        <div className="flex items-center justify-between px-4 pt-4">
          {back ? <button onClick={back} aria-label="Back" className="rounded-full p-2 hover:bg-surface"><ArrowLeftIcon width={20} height={20} /></button> : <span className="size-9" />}
          <button onClick={closeLogin} aria-label="Close" className="rounded-full bg-surface p-2 hover:bg-surface-2"><XIcon width={18} height={18} /></button>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-8 pb-6 sm:px-12">
          <div className="flex justify-center"><LogoMark size={44} /></div>
          <h2 className="mt-3 text-center text-[26px] font-bold tracking-tight">{title}</h2>

          {notice ? (
            <div className="mt-8 rounded-2xl bg-surface p-5 text-center text-sm leading-6">
              <MailIcon width={28} height={28} className="mx-auto mb-2 text-coral-ink" />
              {notice}
            </div>
          ) : (
            <div className="mt-7">
              {modal === "methods" && (
                <div className="space-y-3">
                  <MethodButton icon={<UserIcon width={20} height={20} />} onClick={() => go("email")}>Use email and password</MethodButton>
                  <MethodButton icon={<MailIcon width={20} height={20} />} onClick={() => go("link")}>Get a login link by email</MethodButton>
                  <MethodButton icon={<GoogleIcon />} onClick={google}>Continue with Google</MethodButton>
                </div>
              )}

              {modal === "email" && (
                <form onSubmit={loginEmail} className="space-y-3">
                  <input className={field} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  <div className="relative">
                    <input className={`${field} pr-16`} type={showPw ? "text" : "password"} autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">{showPw ? "Hide" : "Show"}</button>
                  </div>
                  <button type="button" onClick={forgot} className="text-xs font-semibold text-muted hover:text-fg">Forgot password?</button>
                  <button disabled={busy || !email || !password} className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white disabled:opacity-40">{busy ? "Logging in…" : "Log in"}</button>
                </form>
              )}

              {modal === "link" && (
                <form onSubmit={sendLink} className="space-y-3">
                  <p className="text-sm text-muted">We&apos;ll email you a one-time link. No password needed, and new accounts are created automatically.</p>
                  <input className={field} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  <button disabled={busy || !email} className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white disabled:opacity-40">{busy ? "Sending…" : "Send login link"}</button>
                </form>
              )}

              {isReset && (
                <form onSubmit={saveNewPassword} className="space-y-3">
                  <div className="relative">
                    <input className={`${field} pr-16`} type={showPw ? "text" : "password"} autoComplete="new-password" placeholder="New password" aria-label="New password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">{showPw ? "Hide" : "Show"}</button>
                  </div>
                  <p className="text-xs text-muted">{PASSWORD_RULE}</p>
                  <button disabled={busy || !password} className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white disabled:opacity-40">{busy ? "Saving…" : "Save password"}</button>
                </form>
              )}

              {isSignup && step === 0 && (
                <form onSubmit={nextBirthday} className="space-y-3">
                  <p className="text-sm font-semibold">When&apos;s your birthday?</p>
                  <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
                    <select aria-label="Month" className={field} value={birth.m} onChange={(e) => setBirth({ ...birth, m: e.target.value })}>
                      <option value="">Month</option>{MONTHS.map((m) => <option key={m}>{m}</option>)}
                    </select>
                    <select aria-label="Day" className={field} value={birth.d} onChange={(e) => setBirth({ ...birth, d: e.target.value })}>
                      <option value="">Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
                    </select>
                    <select aria-label="Year" className={field} value={birth.y} onChange={(e) => setBirth({ ...birth, y: e.target.value })}>
                      <option value="">Year</option>{Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y}>{y}</option>)}
                    </select>
                  </div>
                  <p className="text-xs text-muted">Your birthday won&apos;t be shown publicly.</p>
                  <button className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white">Next</button>
                  <div className="relative py-2 text-center text-xs text-muted"><span className="bg-bg px-2">or</span></div>
                  <MethodButton icon={<GoogleIcon />} onClick={google}>Continue with Google</MethodButton>
                </form>
              )}

              {isSignup && step === 1 && (
                <form onSubmit={nextEmail} className="space-y-3">
                  <input className={field} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  <div className="relative">
                    <input className={`${field} pr-16`} type={showPw ? "text" : "password"} autoComplete="new-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">{showPw ? "Hide" : "Show"}</button>
                  </div>
                  <ul className="space-y-1 text-xs text-muted">
                    <li className={password.length >= 8 ? "text-emerald-500" : ""}>• 8 characters or more</li>
                    <li className={/[a-zA-Z]/.test(password) && /\d/.test(password) ? "text-emerald-500" : ""}>• Letters and numbers</li>
                  </ul>
                  <button className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white">Next</button>
                </form>
              )}

              {isSignup && step === 2 && (
                <form onSubmit={signUp} className="space-y-3">
                  <p className="text-sm font-semibold">Create a username</p>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">@</span>
                    <input className={`${field} pl-9`} autoComplete="username" placeholder="username" value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 24))} required />
                  </div>
                  <p className="text-xs text-muted">You can change it later in your profile.</p>
                  <button disabled={busy} className="coral-gradient h-12 w-full rounded-xl text-[15px] font-bold text-white disabled:opacity-40">{busy ? "Creating account…" : "Sign up"}</button>
                </form>
              )}

              {error && <p role="alert" className="mt-4 rounded-xl bg-coral/10 px-4 py-3 text-sm text-coral-ink">{error}</p>}
              {!supabase && <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-xs text-muted">Demo mode: sign-in starts working once the Supabase keys are added to the site.</p>}
            </div>
          )}

          <p className="mt-8 text-center text-[11px] leading-5 text-muted">
            By continuing, you agree to Clip Studio&apos;s Terms of Service and confirm that you have read the Privacy Policy.
          </p>
        </div>

        <div className="border-t border-line py-4 text-center text-sm">
          {isReset ? (
            <button onClick={closeLogin} className="font-semibold text-coral-ink">{notice ? "Done" : "Not now"}</button>
          ) : isSignup ? (
            <>Already have an account? <button onClick={() => go("methods")} className="font-semibold text-coral-ink">Log in</button></>
          ) : (
            <>Don&apos;t have an account? <button onClick={() => go("signup")} className="font-semibold text-coral-ink">Sign up</button></>
          )}
        </div>
      </div>
    </div>
  );
}

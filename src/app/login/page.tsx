"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon, startLiveSession, useVelix } from "@/components/site-chrome";

export default function LoginPage() {
  const { isArabic } = useVelix();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity: form.get("identity"),
          password: form.get("password"),
          remember: form.get("remember") === "on",
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null || !("user" in result)) {
        const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
        setMessage(error || (isArabic ? "تعذر تسجيل الدخول. حاول مرة أخرى." : "We couldn't sign you in. Please try again."));
        return;
      }
      const account = result.user;
      if (typeof account !== "object" || account === null || !("name" in account) || !("userId" in account) || typeof account.name !== "string" || typeof account.userId !== "string") {
        setMessage(isArabic ? "تعذر تحميل بيانات الحساب." : "We couldn't load your account details.");
        return;
      }
      startLiveSession({ name: account.name, userId: account.userId });
      const hasPendingTraining = Boolean(sessionStorage.getItem("velix-pending-training"));
      sessionStorage.removeItem("velix-pending-training");
      router.push(hasPendingTraining ? "/online" : "/account");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the sign-in service. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="auth-page">
      <aside className="auth-side">
        <div>
          <p className="eyebrow eyebrow-on-blue"><span className="eyebrow-dot" />{isArabic ? "أهلاً بعودتك" : "GOOD TO SEE YOU AGAIN"}</p>
          <h1>{isArabic ? <>تابع من<br />حيث توقفت.</> : <>Pick up<br />where you left off.</>}</h1>
          <p>{isArabic ? "تدريباتك وملاحظاتك وتقدمك في مكان واحد، جاهزة لخطوتك التالية." : "Your training, notes, and progress are ready for whatever you want to learn next."}</p>
        </div>
      </aside>
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "مساحة المتعلم" : "YOUR LEARNER SPACE"}</p>
          <h2>{isArabic ? "تسجيل الدخول" : "Welcome back"}</h2>
          <p className="auth-lead">{isArabic ? "أدخل بيانات حسابك للمتابعة." : "Sign in to pick up your learning journey."}</p>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="identity">{isArabic ? "البريد الإلكتروني أو رقم المستخدم" : "Email address or user ID"}</label>
              <input id="identity" name="identity" autoComplete="username" required placeholder={isArabic ? "name@example.com أو 12345678" : "name@example.com or 12345678"} />
            </div>
            <div className="field">
              <label htmlFor="password">{isArabic ? "كلمة المرور" : "Password"}</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required placeholder={isArabic ? "أدخل كلمة المرور" : "Enter your password"} />
            </div>
            <div className="remember-row">
              <label className="checkbox-row"><input type="checkbox" name="remember" /><span>{isArabic ? "تذكرني على هذا الجهاز" : "Remember me on this device"}</span></label>
              <a href="#account-help">{isArabic ? "نسيت كلمة المرور؟" : "Forgot password?"}</a>
            </div>
            {message && <p className="field-error" role="status">{message}</p>}
            <button type="submit" className="button" disabled={isSubmitting}>{isSubmitting ? (isArabic ? "جارٍ تسجيل الدخول..." : "Signing in…") : (isArabic ? "تسجيل الدخول" : "Sign in")}<Icon name="arrow" size={17} /></button>
          </form>
          <p className="auth-switch">{isArabic ? "ليس لديك حساب؟ " : "New to Velix? "}<Link href="/register">{isArabic ? "أنشئ حساباً" : "Create an account"}</Link></p>
          <p className="field-hint" id="account-help" style={{ textAlign: "center", marginTop: "1.1rem" }}>
            {isArabic ? "لاستعادة كلمة المرور، تواصل مع فريق Velix." : "To recover your password, contact the Velix team."}
          </p>
        </div>
      </section>
    </main>
  );
}

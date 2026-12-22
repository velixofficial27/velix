"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Icon, useVelix } from "@/components/site-chrome";

export default function RegisterPage() {
  const { isArabic } = useVelix();
  const [message, setMessage] = useState("");
  const [username, setUsername] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const formUsername = String(form.get("username") ?? "");
    const userId = String(form.get("userId") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmPassword") ?? "");
    if (!/^[A-Za-z][A-Za-z0-9_]{2,29}$/.test(formUsername)) {
      setMessage(isArabic ? "استخدم 3 إلى 30 حرفاً إنجليزياً أو رقماً أو _، وابدأ بحرف." : "Use 3–30 English letters, numbers, or underscores, starting with a letter.");
      return;
    }
    if (!/^\d{4,12}$/.test(userId)) {
      setMessage(isArabic ? "رقم المستخدم يجب أن يتكون من 4 إلى 12 رقماً." : "User ID must contain 4–12 digits.");
      return;
    }
    if (password.length < 8) {
      setMessage(isArabic ? "كلمة المرور يجب ألا تقل عن 8 أحرف." : "Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmation) {
      setMessage(isArabic ? "تأكيد كلمة المرور غير مطابق." : "The passwords do not match.");
      return;
    }
    setMessage("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: formUsername, userId, email, password }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
        setMessage(error || (isArabic ? "تعذر إنشاء الحساب. حاول مرة أخرى." : "We couldn't create your account. Please try again."));
        return;
      }
      const confirmationRequired = typeof result === "object" && result !== null && "emailConfirmationRequired" in result && result.emailConfirmationRequired === true;
      setMessage(confirmationRequired
        ? (isArabic ? "أرسلنا رسالة تأكيد إلى بريدك الإلكتروني. أكّد الحساب قبل تسجيل الدخول." : "We sent an account confirmation email. Confirm your account before signing in.")
        : (isArabic ? "تم إنشاء الحساب. يمكنك الآن تسجيل الدخول." : "Your account is ready. You can now sign in."));
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the account service. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="auth-page auth-page-single">
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "أنشئ حسابك" : "CREATE YOUR LEARNER SPACE"}</p>
          <h2>{isArabic ? "ابدأ مع Velix" : "Join Velix"}</h2>
          <p className="auth-lead">{isArabic ? "خطوتك الأولى نحو تعلّم عملي يبدأ الآن." : "Your first step toward practical learning starts here."}</p>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="username">{isArabic ? "اسم المستخدم بالإنجليزية" : "Username (English)"}</label>
              <input id="username" name="username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z][A-Za-z0-9_]{2,29}" placeholder="alex_morgan" />
              <span className="field-hint">{isArabic ? "3 إلى 30 حرفاً، أرقام أو _، ويبدأ بحرف." : "3–30 characters; letters, numbers, or _; start with a letter."}</span>
            </div>
            <div className="field">
              <label htmlFor="userId">{isArabic ? "رقم المستخدم" : "User ID"}</label>
              <input id="userId" name="userId" autoComplete="off" required placeholder={isArabic ? "يُخصص لك عند التسجيل" : "Assigned when your account is created"} />
            </div>
            <div className="field">
              <label htmlFor="email">{isArabic ? "البريد الإلكتروني" : "Email address"}</label>
              <input id="email" name="email" type="email" autoComplete="email" required placeholder="name@example.com" />
            </div>
            <div className="field">
              <label htmlFor="password">{isArabic ? "كلمة المرور" : "Password"}</label>
              <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required placeholder={isArabic ? "8 أحرف على الأقل" : "At least 8 characters"} />
            </div>
            <div className="field">
              <label htmlFor="confirmPassword">{isArabic ? "تأكيد كلمة المرور" : "Confirm password"}</label>
              <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required placeholder={isArabic ? "أعد إدخال كلمة المرور" : "Enter your password again"} />
            </div>
            <label className="checkbox-row"><input type="checkbox" name="remember" /><span>{isArabic ? "تذكرني على هذا الجهاز" : "Remember me on this device"}</span></label>
            {message && <p className="field-error" role="status">{message}</p>}
            <button type="submit" className="button" disabled={isSubmitting}>{isSubmitting ? (isArabic ? "جارٍ إنشاء الحساب..." : "Creating account…") : (isArabic ? "إنشاء الحساب" : "Create account")}<Icon name="arrow" size={17} /></button>
          </form>
          <p className="auth-switch">{isArabic ? "لديك حساب؟ " : "Already have an account? "}<Link href="/login">{isArabic ? "سجّل الدخول" : "Sign in"}</Link></p>
        </div>
      </section>
    </main>
  );
}

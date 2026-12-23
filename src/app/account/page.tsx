"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { endSession, Icon, startLiveSession, useVelix } from "@/components/site-chrome";

type Enrollment = {
  id: string;
  trainingId: string;
  title: string;
  durationMinutes: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readEnrollments(payload: unknown): Enrollment[] {
  if (!isRecord(payload) || !Array.isArray(payload.enrollments)) return [];
  const items: Enrollment[] = [];
  for (const item of payload.enrollments) {
    if (!isRecord(item) || typeof item.training_id !== "string") continue;
    const training = isRecord(item.trainings) ? item.trainings : null;
    if (!training || typeof training.title !== "string") continue;
    items.push({
      id: typeof item.id === "string" ? item.id : item.training_id,
      trainingId: item.training_id,
      title: training.title,
      durationMinutes: typeof training.duration_minutes === "number" ? training.duration_minutes : null,
    });
  }
  return items;
}

function formatDuration(minutes: number | null, isArabic: boolean) {
  if (!minutes || minutes < 1) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return isArabic ? `${hours} س ${rest} د` : `${hours}h ${rest}m`;
  if (hours) return isArabic ? `${hours} ساعة` : `${hours}h`;
  return isArabic ? `${rest} دقيقة` : `${rest}m`;
}

export default function AccountPage() {
  const { isArabic, user } = useVelix();
  const router = useRouter();
  const [enrollmentState, setEnrollmentState] = useState<{ userId: string; items: Enrollment[] } | null>(null);
  const [enrollmentsError, setEnrollmentsError] = useState("");
  const [notice, setNotice] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const userId = user?.userId ?? "";

  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      try {
        const response = await fetch("/api/enrollments");
        const result: unknown = await response.json().catch(() => null);
        if (!active) return;
        if (response.status === 401) {
          setEnrollmentsError(isArabic ? "انتهت الجلسة. سجّل الدخول مرة أخرى لعرض تدريباتك." : "Your session has ended. Sign in again to view your training.");
          return;
        }
        if (!response.ok) {
          setEnrollmentsError(isArabic ? "تعذر تحميل تدريباتك. حاول مرة أخرى." : "We couldn't load your training. Try again.");
          return;
        }
        setEnrollmentsError("");
        setEnrollmentState({ userId, items: readEnrollments(result) });
      } catch {
        if (active) setEnrollmentsError(isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the training service. Check your connection and try again.");
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, isArabic]);

  const enrollments = useMemo(
    () => (enrollmentState && enrollmentState.userId === userId ? enrollmentState.items : []),
    [enrollmentState, userId],
  );
  const enrollmentsLoading = Boolean(user) && !enrollmentsError && enrollmentState?.userId !== userId;

  async function signOut() {
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      if (!response.ok) {
        setNotice(isArabic ? "تعذر تسجيل الخروج. حاول مرة أخرى." : "We couldn't sign you out. Please try again.");
        return;
      }
    } catch {
      setNotice(isArabic ? "تعذر تسجيل الخروج. حاول مرة أخرى." : "We couldn't sign you out. Please try again.");
      return;
    }
    endSession();
    router.push("/");
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("displayName") ?? "").trim();
    if (!name) {
      setNotice(isArabic ? "أدخل اسم العرض قبل الحفظ." : "Enter a display name before saving.");
      return;
    }
    try {
      const response = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
        setNotice(error || (isArabic ? "تعذر تحديث الحساب." : "We couldn't update your profile."));
        return;
      }
      startLiveSession({ name, userId: user.userId });
      setNotice(isArabic ? "تم حفظ بيانات الحساب." : "Your profile was updated.");
    } catch {
      setNotice(isArabic ? "تعذر الاتصال بالخدمة. حاول مرة أخرى." : "We couldn't reach the profile service. Try again.");
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmPassword") ?? "");
    if (password.length < 8) {
      setPasswordNotice(isArabic ? "كلمة المرور يجب ألا تقل عن 8 أحرف." : "Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmation) {
      setPasswordNotice(isArabic ? "تأكيد كلمة المرور غير مطابق." : "The passwords do not match.");
      return;
    }
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
        setPasswordNotice(error || (isArabic ? "تعذر تحديث كلمة المرور." : "We couldn't update your password."));
        return;
      }
      setPasswordNotice(isArabic ? "تم تحديث كلمة المرور." : "Your password was updated.");
      formElement.reset();
    } catch {
      setPasswordNotice(isArabic ? "تعذر الاتصال بالخدمة. حاول مرة أخرى." : "We couldn't reach the password service. Try again.");
    }
  }

  if (!user) {
    return (
      <main id="main-content" className="account-layout">
        <section className="account-main">
          <div className="preview-notice"><Icon name="lock" /><span>{isArabic ? "يلزم تسجيل الدخول لعرض بيانات الحساب." : "Sign in to view your learner account."}</span></div>
          <h1>{isArabic ? "مساحة المتعلم" : "Your learner space"}</h1>
          <p style={{ marginTop: ".5rem", color: "var(--muted)" }}>{isArabic ? "سجّل الدخول لعرض تدريباتك وتقدّمك." : "Sign in to view your training and progress."}</p>
          <Link className="button" style={{ marginTop: "1.2rem" }} href="/login">{isArabic ? "الانتقال لتسجيل الدخول" : "Go to sign in"}<Icon name="arrow" size={16} /></Link>
        </section>
      </main>
    );
  }

  return (
    <main id="main-content" className="account-layout">
      <aside className="account-sidebar">
        <div className="admin-user-avatar">{user.name.slice(0, 1).toUpperCase()}</div>
        <h2 style={{ marginTop: ".8rem" }}>{user.name}</h2>
        <p>{isArabic ? `رقم المستخدم ${user.userId}` : `Learner ID ${user.userId}`}</p>
        <nav className="account-nav" aria-label={isArabic ? "إعدادات الحساب" : "Account navigation"}>
          <a className="active" href="#overview"><Icon name="grid" size={17} />{isArabic ? "نظرة عامة" : "Overview"}</a>
          <a href="#training"><Icon name="book" size={17} />{isArabic ? "تدريباتي" : "My training"}</a>
          <a href="#profile"><Icon name="user" size={17} />{isArabic ? "بيانات الحساب" : "Profile details"}</a>
          <button type="button" onClick={signOut}><Icon name="close" size={17} />{isArabic ? "تسجيل الخروج" : "Sign out"}</button>
        </nav>
      </aside>
      <section className="account-main">
        <section id="overview">
          <div className="account-heading"><div><p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "مرحباً بعودتك" : "WELCOME BACK"}</p><h1>{isArabic ? "تقدّمك يبدأ من هنا." : "Your next step starts here."}</h1></div><Link className="button button-small" href="/online">{isArabic ? "اكتشف تدريباً" : "Find training"}<Icon name="arrow" size={15} /></Link></div>
          <div className="account-panel">
            <h2>{isArabic ? "رحلتك حتى الآن" : "Your learning journey"}</h2>
            <p>{isArabic ? "ابدأ تدريباً جديداً، أو تابع من حيث توقفت." : "Start a new training or continue where you left off."}</p>
            <div className="training-progress" style={{ marginTop: "1.1rem" }}>
              <div className="training-progress-row"><span>{isArabic ? "تدريباتك المسجلة" : "Enrolled training"}</span><strong>{enrollmentsLoading ? "…" : enrollments.length}</strong></div>
            </div>
          </div>
        </section>
        <section className="account-panel" id="training">
          <h2>{isArabic ? "تدريباتي" : "My training"}</h2>
          <p>{isArabic ? "كل تدريباتك الأونلاين في مكان واحد." : "Your online training, all in one place."}</p>
          {enrollmentsLoading ? (
            <p style={{ marginTop: "1rem", color: "var(--muted)" }}>{isArabic ? "جارٍ تحميل تدريباتك..." : "Loading your training..."}</p>
          ) : enrollmentsError ? (
            <div className="empty-state" style={{ marginTop: "1rem" }}><h2>{isArabic ? "تعذر تحميل تدريباتك" : "We couldn't load your training"}</h2><p>{enrollmentsError}</p></div>
          ) : enrollments.length === 0 ? (
            <div className="empty-state" style={{ marginTop: "1rem" }}><h2>{isArabic ? "رحلتك تبدأ بتدريبك الأول" : "Your first training is waiting"}</h2><p>{isArabic ? "استكشف التدريبات الأونلاين واختر ما يناسبك." : "Explore online training and choose a path that fits your goals."}</p><Link className="button button-small" style={{ marginTop: "1rem" }} href="/online">{isArabic ? "استكشف التدريبات" : "Explore training"}<Icon name="arrow" size={15} /></Link></div>
          ) : enrollments.map((item) => {
            const duration = formatDuration(item.durationMinutes, isArabic);
            return (
              <div className="enrolled-course-row" key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>{duration || (isArabic ? "تدريب أونلاين" : "Online training")}</p>
                </div>
                <Link className="button" href={`/training/${item.trainingId}`}>{isArabic ? "متابعة" : "Continue"}<Icon name="arrow" size={14} /></Link>
              </div>
            );
          })}
        </section>
        <section className="account-panel" id="profile">
          <h2>{isArabic ? "بيانات الحساب" : "Profile details"}</h2>
          <p>{isArabic ? "حدّث بيانات العرض الخاصة بك." : "Update the display details for your learner profile."}</p>
          <form onSubmit={saveProfile} style={{ maxWidth: "540px" }}>
            <div className="account-details">
              <div className="detail-row"><span>{isArabic ? "رقم المستخدم" : "User ID"}</span><strong>{user.userId}</strong></div>
              <div className="detail-row"><span>{isArabic ? "نوع الحساب" : "Account type"}</span><strong>{isArabic ? "متعلم" : "Learner"}</strong></div>
            </div>
            <div className="field"><label htmlFor="displayName">{isArabic ? "اسم العرض" : "Display name"}</label><input id="displayName" name="displayName" defaultValue={user.name} /></div>
            {notice && <p className="modal-status" role="status">{notice}</p>}
            <button type="submit" className="button button-small" style={{ marginTop: "1rem" }}>{isArabic ? "حفظ اسم العرض" : "Save display name"}</button>
          </form>
          <div className="training-content-panel" style={{ marginTop: "1.3rem" }}>
            <h2>{isArabic ? "تغيير كلمة المرور" : "Change password"}</h2>
            <form onSubmit={savePassword} style={{ maxWidth: "540px" }}>
              <div className="field"><label htmlFor="new-password">{isArabic ? "كلمة المرور الجديدة" : "New password"}</label><input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required /></div>
              <div className="field"><label htmlFor="confirm-new-password">{isArabic ? "تأكيد كلمة المرور" : "Confirm new password"}</label><input id="confirm-new-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></div>
              {passwordNotice && <p className="modal-status" role="status">{passwordNotice}</p>}
              <button type="submit" className="button button-small" style={{ marginTop: "1rem" }}>{isArabic ? "تحديث كلمة المرور" : "Update password"}</button>
            </form>
          </div>
        </section>
      </section>
    </main>
  );
}

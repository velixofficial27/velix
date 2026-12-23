"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon, useVelix } from "@/components/site-chrome";
import { normalizeEnrollmentCode } from "@/lib/enrollment-code";

type OnlineTraining = {
  id: string;
  title: string;
  category: string;
  description: string;
  duration: string | null;
  contactPhone: string | null;
};

function readDuration(value: unknown) {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  return null;
}

const artTones = ["blue", "cream", "lilac", "teal", "peach", "ink"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTrainings(payload: unknown): OnlineTraining[] {
  if (!isRecord(payload) || !Array.isArray(payload.trainings)) return [];
  const trainings: OnlineTraining[] = [];
  for (const item of payload.trainings) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") continue;
    trainings.push({
      id: item.id,
      title: item.title,
      category: typeof item.category === "string" ? item.category : "",
      description: typeof item.description === "string" ? item.description : "",
      duration: readDuration(item.duration_minutes),
      contactPhone: typeof item.contact_phone === "string" && item.contact_phone ? item.contact_phone : null,
    });
  }
  return trainings;
}

function readEnrolledIds(payload: unknown): string[] {
  if (!isRecord(payload) || !Array.isArray(payload.enrollments)) return [];
  const ids: string[] = [];
  for (const item of payload.enrollments) {
    if (isRecord(item) && typeof item.training_id === "string") ids.push(item.training_id);
  }
  return ids;
}

export default function OnlineTrainingPage() {
  const { isArabic, user } = useVelix();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [trainings, setTrainings] = useState<OnlineTraining[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [enrollmentState, setEnrollmentState] = useState<{ userId: string; ids: string[] } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const userId = user?.userId ?? "";

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch("/api/trainings?kind=online");
        const result: unknown = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) {
          setError(isArabic ? "تعذر تحميل التدريبات الأونلاين. حاول مرة أخرى." : "We couldn't load online training. Try again.");
          return;
        }
        setTrainings(readTrainings(result));
      } catch {
        if (active) setError(isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the training service. Check your connection and try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isArabic]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const response = await fetch("/api/enrollments").catch(() => null);
      if (!response || !response.ok) return;
      const result: unknown = await response.json().catch(() => null);
      if (active) setEnrollmentState({ userId, ids: readEnrolledIds(result) });
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const enrolledIds = useMemo(
    () => (enrollmentState && enrollmentState.userId === userId ? enrollmentState.ids : []),
    [enrollmentState, userId],
  );
  const selectedCourse = trainings.find((course) => course.id === selectedId) ?? null;
  const filteredCourses = useMemo(
    () => trainings.filter((course) => `${course.title} ${course.category} ${course.description}`.toLowerCase().includes(query.trim().toLowerCase())),
    [trainings, query],
  );
  const hasQuery = query.trim().length > 0;
  const selectedEnrolled = Boolean(selectedCourse && enrolledIds.includes(selectedCourse.id));

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCourse || !user || submitting) return;
    const form = new FormData(event.currentTarget);
    const code = normalizeEnrollmentCode(String(form.get("accessCode") ?? ""));
    if (!code) {
      setStatus(isArabic ? "كود التسجيل غير صالح. تحقق من الكود وحاول مرة أخرى." : "That enrollment code isn't valid. Check the code and try again.");
      return;
    }
    setStatus("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trainingId: selectedCourse.id, code }),
      });
      if (response.ok || response.status === 409) {
        setEnrollmentState({ userId: user.userId, ids: Array.from(new Set([...enrolledIds, selectedCourse.id])) });
        setStatus(response.ok
          ? (isArabic ? "تم التسجيل في التدريب بنجاح." : "You're enrolled in this training.")
          : (isArabic ? "أنت مسجل بالفعل في هذا التدريب." : "You are already enrolled in this training."));
        return;
      }
      if (response.status === 400) {
        setStatus(isArabic ? "كود التسجيل غير صالح. تحقق من الكود وحاول مرة أخرى." : "That enrollment code isn't valid. Check the code and try again.");
        return;
      }
      if (response.status === 401) {
        setStatus(isArabic ? "انتهت الجلسة. سجّل الدخول مرة أخرى للمتابعة." : "Your session has ended. Sign in again to continue.");
        return;
      }
      const failure = await response.json().catch(() => null);
      const serverMessage = isRecord(failure) && typeof failure.error === "string" && /[\u0600-\u06FF]/.test(failure.error) ? failure.error : "";
      setStatus(serverMessage || (isArabic ? "تعذر إكمال التسجيل حالياً. حاول مرة أخرى." : "We couldn't complete the enrollment. Try again."));
    } catch {
      setStatus(isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the enrollment service. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function openEnrollment(courseId: string) {
    if (!user) {
      sessionStorage.setItem("velix-pending-training", courseId);
      router.push("/login");
      return;
    }
    setStatus("");
    setSelectedId(courseId);
  }

  return (
    <main id="main-content">
      <section className="catalog-section">
        <div className="catalog-tools">
          <p className="catalog-count">{loading ? "..." : isArabic ? `${filteredCourses.length} تدريبات أونلاين` : `${filteredCourses.length} online trainings`}</p>
          <label className="search-field">
            <Icon name="search" size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? "ابحث عن تدريب" : "Search training"} aria-label={isArabic ? "ابحث عن تدريب" : "Search training"} />
          </label>
        </div>
        {!loading && !error && (
          <div className="course-grid">
            {filteredCourses.map((course, index) => {
              const isEnrolled = Boolean(enrolledIds.includes(course.id));
              return (
                <article className="course-card" key={course.id}>
                  <div className={`course-art course-art-${artTones[index % artTones.length]}`}>
                    <span className="course-art-title">{course.title}</span>
                    <span className="course-symbol" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="course-card-body">
                    <div className="course-meta"><span>{course.category}</span></div>
                    <h2>{course.title}</h2>
                    <p>{course.description}</p>
                    <div className="course-card-footer">
                      <span className="course-duration"><Icon name="clock" size={15} />{course.duration || (isArabic ? "المدة تُعلن قريباً" : "Duration to be announced")}</span>
                      {isEnrolled ? (
                        <Link className="button button-small" href={`/training/${course.id}`}>{isArabic ? "متابعة التدريب" : "Continue"}<Icon name="arrow" size={14} /></Link>
                      ) : (
                        <button className="button button-small" onClick={() => openEnrollment(course.id)}>{isArabic ? "سجّل بالتدريب" : "Enroll"}<Icon name="arrow" size={14} /></button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {loading && <div className="empty-state"><h2>{isArabic ? "جارٍ تحميل التدريبات..." : "Loading training..."}</h2></div>}
        {!loading && error && <div className="empty-state"><h2>{isArabic ? "تعذر تحميل التدريبات" : "Unable to load training"}</h2><p>{error}</p></div>}
        {!loading && !error && filteredCourses.length === 0 && (
          <div className="empty-state">
            <h2>{hasQuery ? (isArabic ? "لا توجد نتائج مطابقة" : "No matching training") : (isArabic ? "لا توجد تدريبات أونلاين متاحة حالياً" : "No online training is available yet")}</h2>
            <p>{hasQuery ? (isArabic ? "جرّب كلمة بحث أخرى." : "Try another search term.") : (isArabic ? "عد قريباً لاكتشاف التدريبات الجديدة." : "Check back soon for new training.")}</p>
          </div>
        )}
      </section>
      {selectedCourse && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="enroll-title">
            <div className="modal-head">
              <div><p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "خطوتك التالية" : "YOUR NEXT STEP"}</p><h2 id="enroll-title">{isArabic ? "انضم إلى التدريب" : "Join this training"}</h2></div>
              <button className="modal-close" onClick={() => setSelectedId(null)} aria-label={isArabic ? "إغلاق" : "Close"}><Icon name="close" /></button>
            </div>
            <p><strong>{selectedCourse.title}</strong></p>
            <p>{isArabic ? "لاستلام كود التسجيل، تواصل مع فريق التدريب." : "To receive your enrollment code, contact the training team."}</p>
            {selectedCourse.contactPhone ? <span className="modal-phone" dir="ltr">{selectedCourse.contactPhone}</span> : <p className="field-hint">{isArabic ? "لم يُضف رقم تواصل لهذا التدريب." : "No contact number has been added for this training."}</p>}
            <form onSubmit={enroll}>
              <div className="field">
                <label htmlFor="accessCode">{isArabic ? "كود التسجيل" : "Enrollment code"}</label>
                <input id="accessCode" name="accessCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} required placeholder={isArabic ? "مثال: VX-7K2M-Q9XD" : "e.g. VX-7K2M-Q9XD"} />
              </div>
              {status && <p className="modal-status" role="status">{status}</p>}
              <button className="button" type="submit" disabled={submitting}>{submitting ? (isArabic ? "جارٍ التحقق..." : "Checking…") : (isArabic ? "تأكيد التسجيل" : "Confirm enrollment")}<Icon name="arrow" size={16} /></button>
            </form>
            {selectedEnrolled && <Link className="text-link" style={{ marginTop: "1rem" }} href={`/training/${selectedCourse.id}`}>{isArabic ? "ابدأ التدريب" : "Open your training"}<Icon name="arrow" size={16} /></Link>}
          </section>
        </div>
      )}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon, useVelix } from "@/components/site-chrome";
import { onlineCourses } from "@/lib/courses";
import { setSessionValue, useSessionValue } from "@/lib/use-session-value";

export default function OnlineTrainingPage() {
  const { isArabic, user } = useVelix();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const enrollmentsSnapshot = useSessionValue("velix-preview-enrollments", "velix-preview-enrollments-changed", "[]");
  const enrolled = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(enrollmentsSnapshot);
      return Array.isArray(parsed) && parsed.every((id) => typeof id === "string") ? parsed : [];
    } catch {
      return [];
    }
  }, [enrollmentsSnapshot]);
  const selectedCourse = onlineCourses.find((course) => course.id === selectedId);
  const filteredCourses = useMemo(
    () => onlineCourses.filter((course) => `${course.title} ${course.category} ${course.description}`.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get("accessCode") ?? "").trim().toUpperCase();
    if (!selectedCourse) return;
    if (!user?.preview) {
      setStatus(isArabic ? "كود التسجيل غير صالح. تواصل مع فريق التدريب للحصول على الكود." : "That enrollment code isn't valid. Contact the training team for your code.");
      return;
    }
    if (code !== "VELIX-DEMO") {
      setStatus(isArabic ? "كود التسجيل غير صالح. تحقق من الكود وحاول مرة أخرى." : "That enrollment code isn't valid. Check the code and try again.");
      return;
    }
    const next = Array.from(new Set([...enrolled, selectedCourse.id]));
    setSessionValue("velix-preview-enrollments", JSON.stringify(next), "velix-preview-enrollments-changed");
    setStatus(isArabic ? "تم التسجيل في التدريب بنجاح." : "You're enrolled in this training.");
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
          <p className="catalog-count">{isArabic ? `${filteredCourses.length} تدريبات أونلاين` : `${filteredCourses.length} online trainings`}</p>
          <label className="search-field">
            <Icon name="search" size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? "ابحث عن تدريب" : "Search training"} aria-label={isArabic ? "ابحث عن تدريب" : "Search training"} />
          </label>
        </div>
        <div className="course-grid">
          {filteredCourses.map((course, index) => {
            const isEnrolled = Boolean(user?.preview && enrolled.includes(course.id));
            return (
              <article className="course-card" key={course.id}>
                <div className={`course-art course-art-${course.art}`}>
                  <span className="course-art-title">{isArabic ? ["الثقة الرقمية", "أساسيات إدارة المشاريع", "التواصل في العمل", "حل المشكلات الإبداعي", "قصتك المهنية", "مدخل إلى البيانات"][index] : course.title}</span>
                  <span className="course-symbol" aria-hidden="true">{course.symbol}</span>
                </div>
                <div className="course-card-body">
                  <div className="course-meta"><span>{course.lessons} {isArabic ? "دروس" : "lessons"}</span></div>
                  <h2>{isArabic ? ["الثقة الرقمية", "أساسيات إدارة المشاريع", "التواصل في العمل", "حل المشكلات الإبداعي", "قصتك المهنية", "مدخل إلى البيانات"][index] : course.title}</h2>
                  <p>{isArabic ? "مسار تعليمي عملي يساعدك على بناء مهاراتك وتطبيقها خطوة بخطوة." : course.description}</p>
                  <div className="course-card-footer">
                    <span className="course-duration"><Icon name="clock" size={15} />{course.duration}</span>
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
        {filteredCourses.length === 0 && <div className="empty-state"><h2>{isArabic ? "لا توجد نتائج مطابقة" : "No matching training"}</h2><p>{isArabic ? "جرّب كلمة بحث أخرى." : "Try another search term."}</p></div>}
      </section>
      {selectedCourse && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="enroll-title">
            <div className="modal-head">
              <div><p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "خطوتك التالية" : "YOUR NEXT STEP"}</p><h2 id="enroll-title">{isArabic ? "انضم إلى التدريب" : "Join this training"}</h2></div>
              <button className="modal-close" onClick={() => setSelectedId(null)} aria-label={isArabic ? "إغلاق" : "Close"}><Icon name="close" /></button>
            </div>
            <p><strong>{selectedCourse.title}</strong></p>
            <p>{isArabic ? "لاستلام كود التسجيل، تواصل مع رقم المؤسسة." : "To receive your enrollment code, contact the training team."}</p>
            {selectedCourse.phone ? <span className="modal-phone">{selectedCourse.phone}</span> : <p className="field-hint">{isArabic ? "سيظهر رقم التواصل بعد إعداد بيانات المؤسسة." : "The contact number will appear once the organization profile is configured."}</p>}
            <form onSubmit={enroll}>
              <div className="field">
                <label htmlFor="accessCode">{isArabic ? "كود التسجيل" : "Enrollment code"}</label>
                <input id="accessCode" name="accessCode" autoComplete="off" required placeholder={isArabic ? "أدخل الكود" : "Enter your code"} />
              </div>
              {status && <p className="modal-status" role="status">{status}</p>}
              <button className="button" type="submit">{isArabic ? "تأكيد التسجيل" : "Confirm enrollment"}<Icon name="arrow" size={16} /></button>
            </form>
            {enrolled.includes(selectedCourse.id) && <Link className="text-link" style={{ marginTop: "1rem" }} href={`/training/${selectedCourse.id}`}>{isArabic ? "ابدأ التدريب" : "Open your training"}<Icon name="arrow" size={16} /></Link>}
          </section>
        </div>
      )}
    </main>
  );
}

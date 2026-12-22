"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon, useVelix } from "@/components/site-chrome";
import { onlineCourses } from "@/lib/courses";
import { setSessionValue, useSessionValue } from "@/lib/use-session-value";

const lessonCatalog = [
  { title: "Welcome to your learning path", duration: "08:24" },
  { title: "Start with the essentials", duration: "14:10" },
  { title: "Try it in a real scenario", duration: "18:32" },
  { title: "Reflect and take the next step", duration: "11:06" },
  { title: "Build a practical routine", duration: "12:48" },
  { title: "Use feedback to improve", duration: "16:04" },
  { title: "Bring the ideas together", duration: "13:25" },
  { title: "Put your learning into action", duration: "10:18" },
  { title: "Review your progress", duration: "09:52" },
  { title: "Plan the next step", duration: "08:39" },
];

export default function TrainingDetailPage() {
  const params = useParams<{ id: string }>();
  const { isArabic, user } = useVelix();
  const course = useMemo(() => onlineCourses.find((item) => item.id === params.id), [params.id]);
  const enrollmentSnapshot = useSessionValue("velix-preview-enrollments", "velix-preview-enrollments-changed", "[]");
  const progressSnapshot = useSessionValue(`velix-progress-${params.id}`, "velix-preview-progress-changed", "[]");
  const [activeLesson, setActiveLesson] = useState(0);
  const [videoOpen, setVideoOpen] = useState(false);
  const enrolled = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(enrollmentSnapshot);
      return Array.isArray(parsed) && parsed.every((id) => typeof id === "string") ? parsed.includes(params.id) : false;
    } catch {
      return false;
    }
  }, [enrollmentSnapshot, params.id]);
  const completedLessons = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(progressSnapshot);
      return Array.isArray(parsed) && parsed.every((item) => Number.isInteger(item)) ? parsed as number[] : [];
    } catch {
      return [];
    }
  }, [progressSnapshot]);
  const lessons = course ? lessonCatalog.slice(0, course.lessons) : [];
  const progress = Math.round((completedLessons.length / Math.max(lessons.length, 1)) * 100);

  function markComplete() {
    const next = Array.from(new Set([...completedLessons, activeLesson]));
    setSessionValue(`velix-progress-${params.id}`, JSON.stringify(next), "velix-preview-progress-changed");
    setVideoOpen(false);
  }

  if (!course) {
    return <main id="main-content" className="catalog-section"><div className="empty-state"><h2>{isArabic ? "التدريب غير موجود" : "Training not found"}</h2><p>{isArabic ? "تحقق من الرابط أو عد إلى قائمة التدريبات." : "Check the link or return to the training catalog."}</p><Link href="/online" className="button button-small" style={{ marginTop: "1rem" }}>{isArabic ? "التدريبات الأونلاين" : "Online training"}</Link></div></main>;
  }

  if (!user || !user.preview || !enrolled) {
    return (
      <main id="main-content" className="catalog-section">
        <div className="empty-state">
          <span className="resource-icon" style={{ marginInline: "auto" }}><Icon name="lock" /></span>
          <h2 style={{ marginTop: "1rem" }}>{isArabic ? "هذا التدريب للمتدربين المسجلين" : "This training is for enrolled learners"}</h2>
          <p>{isArabic ? "سجّل في هذا التدريب وأدخل كود التسجيل للوصول إلى الدروس." : "Enroll in this training and enter your enrollment code to access the lessons."}</p>
          <Link href={user ? "/online" : "/login"} className="button button-small" style={{ marginTop: "1rem" }}>{user ? (isArabic ? "العودة إلى التدريبات" : "Return to training") : (isArabic ? "تسجيل الدخول" : "Sign in")}<Icon name="arrow" size={14} /></Link>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content">
      <div className="page-intro" style={{ paddingBlock: "2.3rem" }}>
        <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "مسار تعلّمك" : "YOUR LEARNING PATH"}</p>
        <h1 style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>{course.title}</h1>
        <p>{course.description}</p>
      </div>
      <div className="training-layout">
        <section className="training-main">
          <div className="video-stage">
            <div className="video-placeholder">
              <button className="video-placeholder-button" onClick={() => setVideoOpen(true)} aria-label={isArabic ? "فتح معاينة الدرس" : "Open lesson preview"}><Icon name="play" size={28} /></button>
              <p>{isArabic ? `الدرس ${activeLesson + 1}: ${lessons[activeLesson].title}` : `Lesson ${activeLesson + 1}: ${lessons[activeLesson].title}`}</p>
              <span className="field-hint" style={{ color: "oklch(88% .025 250)" }}>{isArabic ? "ملفات الفيديو ستظهر بعد إعداد Cloudflare R2." : "Video files appear here once Cloudflare R2 is configured."}</span>
            </div>
          </div>
          <section className="training-content-panel">
            <h2>{isArabic ? "محتوى التدريب" : "Course lessons"}</h2>
            <p>{isArabic ? "اختر درساً لمعاينة تفاصيله ومتابعة مسارك." : "Choose a lesson to preview it and continue your learning path."}</p>
            <div className="lesson-list">
              {lessons.map((lesson, index) => (
                <button key={lesson.title} className={`lesson-button${activeLesson === index ? " is-active" : ""}`} onClick={() => setActiveLesson(index)}>
                  <span className="lesson-index">{completedLessons.includes(index) ? <Icon name="check" size={16} /> : String(index + 1).padStart(2, "0")}</span>
                  <span><strong>{isArabic ? `الدرس ${index + 1}` : `Training ${index + 1}: ${lesson.title}`}</strong><small>{isArabic ? lesson.title : "Core lesson"}</small></span>
                  <time>{lesson.duration}</time>
                </button>
              ))}
            </div>
          </section>
          <section className="training-content-panel">
            <h2>{isArabic ? "مرفقات العمل" : "Work resources"}</h2>
            <p>{isArabic ? "ستظهر الملفات المرتبطة بهذا الدرس هنا بعد رفعها من الإدارة." : "Resources linked to this lesson will appear here after an admin uploads them."}</p>
            <div className="resource-list"><div className="resource-row"><span className="resource-icon"><Icon name="file" size={17} /></span><span><strong>{isArabic ? "ملف تطبيقي" : "Practice worksheet"}</strong><small>{isArabic ? "غير متاح حالياً" : "Not available right now"}</small></span></div></div>
          </section>
        </section>
        <aside className="training-sidebar">
          <p className="course-tag">{isArabic ? "تقدّمك" : "YOUR PROGRESS"}</p>
          <h2>{isArabic ? "رحلتك خطوة بخطوة" : "A little further each lesson"}</h2>
          <p>{isArabic ? "أكمل الدروس لمتابعة تقدمك." : "Complete lessons to track your progress."}</p>
          <div className="training-progress">
            <div className="training-progress-row"><span>{isArabic ? "التقدم" : "Course progress"}</span><strong>{progress}%</strong></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
          </div>
          <div className="resource-list">
            <p className="course-tag" style={{ marginBlock: "1rem .25rem" }}>{isArabic ? "معلومات التدريب" : "TRAINING DETAILS"}</p>
            <div className="resource-row"><span className="resource-icon"><Icon name="video" size={17} /></span><span><strong>{course.lessons} {isArabic ? "دروس" : "lessons"}</strong><small>{course.duration}</small></span></div>
            <div className="resource-row"><span className="resource-icon"><Icon name="file" size={17} /></span><span><strong>{isArabic ? "مرفقات أساسية" : "Course resources"}</strong><small>{isArabic ? "تدار من لوحة الإدارة" : "Managed by the admin"}</small></span></div>
          </div>
          <button className="button" style={{ width: "100%", marginTop: "1.2rem" }} onClick={() => setVideoOpen(true)}>{isArabic ? "متابعة الدرس" : "Continue lesson"}<Icon name="arrow" size={15} /></button>
        </aside>
      </div>
      {videoOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setVideoOpen(false); }}>
          <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="video-title">
            <div className="modal-head"><div><p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "مشغل الفيديو" : `TRAINING ${activeLesson + 1}`}</p><h2 id="video-title">{lessons[activeLesson].title}</h2></div><button className="modal-close" onClick={() => setVideoOpen(false)} aria-label={isArabic ? "إغلاق" : "Close"}><Icon name="close" /></button></div>
            <div className="video-stage" style={{ minHeight: "220px", marginTop: "1rem" }}>
              <div className="video-placeholder"><Icon name="video" size={32} /><p>{isArabic ? "الفيديو غير متاح حالياً." : "This lesson's video isn't available right now."}</p><span className="field-hint" style={{ color: "oklch(88% .025 250)" }}>{isArabic ? "اربط Cloudflare R2 لعرض الفيديو الفعلي." : "Connect Cloudflare R2 to deliver the lesson video."}</span></div>
            </div>
            <button className="button" onClick={markComplete}>{isArabic ? "تحديد الدرس كمكتمل" : "Mark lesson complete"}<Icon name="check" size={16} /></button>
          </section>
        </div>
      )}
    </main>
  );
}

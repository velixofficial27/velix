"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, useVelix } from "@/components/site-chrome";

type Training = {
  id: string;
  kind: string;
  title: string;
  category: string;
  description: string;
  durationMinutes: number | null;
};

type VideoLesson = {
  id: string;
  title: string;
  objectKey: string;
  displayOrder: number;
  durationSeconds: number | null;
};

type ResourceFile = {
  id: string;
  title: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  afterVideoOrder: number;
};

type TrainingDetailState = {
  status: "loading" | "ready" | "missing" | "error";
  training: Training | null;
  enrolled: boolean;
  videos: VideoLesson[];
  resources: ResourceFile[];
  completedIds: string[];
  error: string;
};

const initialState: TrainingDetailState = {
  status: "loading",
  training: null,
  enrolled: false,
  videos: [],
  resources: [],
  completedIds: [],
  error: "",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTrainingDetail(payload: unknown): Omit<TrainingDetailState, "status" | "error"> | null {
  if (!isRecord(payload) || !isRecord(payload.training)) return null;
  const raw = payload.training;
  if (typeof raw.id !== "string" || typeof raw.title !== "string") return null;
  const training: Training = {
    id: raw.id,
    kind: typeof raw.kind === "string" ? raw.kind : "",
    title: raw.title,
    category: typeof raw.category === "string" ? raw.category : "",
    description: typeof raw.description === "string" ? raw.description : "",
    durationMinutes: typeof raw.duration_minutes === "number" ? raw.duration_minutes : null,
  };
  const videos: VideoLesson[] = [];
  if (Array.isArray(payload.videos)) {
    for (const item of payload.videos) {
      if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.object_key !== "string") continue;
      videos.push({
        id: item.id,
        title: item.title,
        objectKey: item.object_key,
        displayOrder: typeof item.display_order === "number" ? item.display_order : videos.length + 1,
        durationSeconds: typeof item.duration_seconds === "number" ? item.duration_seconds : null,
      });
    }
  }
  const resources: ResourceFile[] = [];
  if (Array.isArray(payload.resources)) {
    for (const item of payload.resources) {
      if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.object_key !== "string") continue;
      resources.push({
        id: item.id,
        title: item.title,
        objectKey: item.object_key,
        fileName: typeof item.file_name === "string" ? item.file_name : "",
        contentType: typeof item.content_type === "string" ? item.content_type : "",
        afterVideoOrder: typeof item.after_video_order === "number" ? item.after_video_order : 1,
      });
    }
  }
  const completedIds: string[] = [];
  if (Array.isArray(payload.progress)) {
    for (const item of payload.progress) {
      if (isRecord(item) && typeof item.video_id === "string" && typeof item.completed_at === "string") completedIds.push(item.video_id);
    }
  }
  return { training, enrolled: payload.enrolled === true, videos, resources, completedIds };
}

function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function formatDuration(minutes: number | null, isArabic: boolean) {
  if (!minutes || minutes < 1) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return isArabic ? `${hours} س ${rest} د` : `${hours}h ${rest}m`;
  if (hours) return isArabic ? `${hours} ساعة` : `${hours}h`;
  return isArabic ? `${rest} دقيقة` : `${rest}m`;
}

export default function TrainingDetailPage() {
  const params = useParams<{ id: string }>();
  const { isArabic, user } = useVelix();
  const [detail, setDetail] = useState<TrainingDetailState>(initialState);
  const [activeLesson, setActiveLesson] = useState(0);
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState("");
  const [progressBusy, setProgressBusy] = useState(false);
  const [progressError, setProgressError] = useState("");
  const [resourceBusyId, setResourceBusyId] = useState("");
  const [resourceError, setResourceError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(`/api/trainings/${encodeURIComponent(params.id)}`);
        const result: unknown = await response.json().catch(() => null);
        if (!active) return;
        if (response.status === 404) {
          setDetail({ ...initialState, status: "missing" });
          return;
        }
        const parsed = readTrainingDetail(result);
        if (!response.ok || !parsed) {
          setDetail({ ...initialState, status: "error", error: isArabic ? "تعذر تحميل التدريب. حاول مرة أخرى." : "We couldn't load this training. Try again." });
          return;
        }
        setDetail({ status: "ready", ...parsed, error: "" });
        setActiveLesson(0);
        setVideoOpen(false);
        setVideoUrl("");
        setVideoError("");
        setProgressError("");
        setResourceError("");
      } catch {
        if (active) {
          setDetail({ ...initialState, status: "error", error: isArabic ? "تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة." : "We couldn't reach the training service. Check your connection and try again." });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [params.id, isArabic]);

  const status = detail.training && detail.training.id !== params.id ? "loading" : detail.status;
  const training = detail.training;
  const videos = detail.videos;
  const resources = detail.resources;
  const activeVideo = videos[activeLesson] ?? null;
  const completedCount = detail.completedIds.filter((id) => videos.some((video) => video.id === id)).length;
  const progress = videos.length > 0 ? Math.round((completedCount / videos.length) * 100) : 0;

  async function openVideo() {
    if (!activeVideo) return;
    setVideoOpen(true);
    setVideoUrl("");
    setVideoError("");
    setVideoLoading(true);
    try {
      const response = await fetch("/api/storage/download-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectKey: activeVideo.objectKey, kind: "video" }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(result) || typeof result.downloadUrl !== "string") {
        setVideoError(response.status === 503
          ? (isArabic ? "ملفات الفيديو غير متاحة حالياً. حاول لاحقاً." : "Lesson videos aren't available right now. Try again later.")
          : (isArabic ? "تعذر تحميل الفيديو. حاول مرة أخرى." : "We couldn't load this video. Try again."));
        return;
      }
      setVideoUrl(result.downloadUrl);
    } catch {
      setVideoError(isArabic ? "تعذر الاتصال بالخدمة. حاول مرة أخرى." : "We couldn't reach the service. Try again.");
    } finally {
      setVideoLoading(false);
    }
  }

  function closeVideo() {
    setVideoOpen(false);
    setVideoUrl("");
    setVideoError("");
  }

  function selectLesson(index: number) {
    setActiveLesson(index);
    setVideoOpen(false);
    setVideoUrl("");
    setVideoError("");
    setProgressError("");
  }

  async function markComplete() {
    if (!activeVideo || progressBusy) return;
    setProgressError("");
    setProgressBusy(true);
    try {
      const response = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId: activeVideo.id, completed: true }),
      });
      if (!response.ok) {
        setProgressError(response.status === 401
          ? (isArabic ? "انتهت الجلسة. سجّل الدخول مرة أخرى." : "Your session has ended. Sign in again.")
          : (isArabic ? "تعذر حفظ تقدمك. حاول مرة أخرى." : "We couldn't save your progress. Try again."));
        return;
      }
      const completedId = activeVideo.id;
      setDetail((prev) => (prev.completedIds.includes(completedId) ? prev : { ...prev, completedIds: [...prev.completedIds, completedId] }));
      closeVideo();
    } catch {
      setProgressError(isArabic ? "تعذر الاتصال بالخدمة. حاول مرة أخرى." : "We couldn't reach the service. Try again.");
    } finally {
      setProgressBusy(false);
    }
  }

  async function downloadResource(resource: ResourceFile) {
    setResourceError("");
    setResourceBusyId(resource.id);
    try {
      const response = await fetch("/api/storage/download-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectKey: resource.objectKey, kind: "resource" }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecord(result) || typeof result.downloadUrl !== "string") {
        setResourceError(response.status === 503
          ? (isArabic ? "الملفات غير متاحة حالياً. حاول لاحقاً." : "Files aren't available right now. Try again later.")
          : (isArabic ? "تعذر تحميل الملف. حاول مرة أخرى." : "We couldn't load this file. Try again."));
        return;
      }
      window.open(result.downloadUrl, "_blank", "noopener");
    } catch {
      setResourceError(isArabic ? "تعذر الاتصال بالخدمة. حاول مرة أخرى." : "We couldn't reach the service. Try again.");
    } finally {
      setResourceBusyId("");
    }
  }

  if (status === "loading") {
    return (
      <main id="main-content" className="catalog-section">
        <div className="empty-state"><h2>{isArabic ? "جارٍ تحميل التدريب..." : "Loading training..."}</h2></div>
      </main>
    );
  }

  if (status === "missing") {
    return (
      <main id="main-content" className="catalog-section">
        <div className="empty-state">
          <h2>{isArabic ? "التدريب غير موجود" : "Training not found"}</h2>
          <p>{isArabic ? "تحقق من الرابط أو عد إلى قائمة التدريبات." : "Check the link or return to the training catalog."}</p>
          <Link href="/online" className="button button-small" style={{ marginTop: "1rem" }}>{isArabic ? "التدريبات الأونلاين" : "Online training"}</Link>
        </div>
      </main>
    );
  }

  if (status === "error" || !training) {
    return (
      <main id="main-content" className="catalog-section">
        <div className="empty-state">
          <h2>{isArabic ? "تعذر تحميل التدريب" : "We couldn't load this training"}</h2>
          <p>{detail.error}</p>
          <Link href="/online" className="button button-small" style={{ marginTop: "1rem" }}>{isArabic ? "التدريبات الأونلاين" : "Online training"}</Link>
        </div>
      </main>
    );
  }

  if (!detail.enrolled) {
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

  const duration = formatDuration(training.durationMinutes, isArabic);

  return (
    <main id="main-content">
      <div className="page-intro" style={{ paddingBlock: "2.3rem" }}>
        <p className="eyebrow"><span className="eyebrow-dot" />{training.category || (isArabic ? "مسار تعلّمك" : "YOUR LEARNING PATH")}</p>
        <h1 style={{ fontSize: "clamp(2rem, 4vw, 3rem)" }}>{training.title}</h1>
        <p>{training.description}</p>
      </div>
      <div className="training-layout">
        <section className="training-main">
          <div className="video-stage">
            {activeVideo ? (
              <div className="video-placeholder">
                <button className="video-placeholder-button" onClick={() => { void openVideo(); }} aria-label={isArabic ? "تشغيل الدرس" : "Play lesson"}><Icon name="play" size={28} /></button>
                <p>{isArabic ? `الدرس ${activeLesson + 1}: ${activeVideo.title}` : `Lesson ${activeLesson + 1}: ${activeVideo.title}`}</p>
                {activeVideo.durationSeconds ? <span className="field-hint" style={{ color: "oklch(88% .025 250)" }}>{formatClock(activeVideo.durationSeconds)}</span> : null}
              </div>
            ) : (
              <div className="video-placeholder">
                <Icon name="video" size={32} />
                <p>{isArabic ? "لم تُضف دروس لهذا التدريب بعد." : "No lessons have been added to this training yet."}</p>
              </div>
            )}
          </div>
          <section className="training-content-panel">
            <h2>{isArabic ? "محتوى التدريب" : "Course lessons"}</h2>
            <p>{isArabic ? "اختر درساً لمتابعة مسارك." : "Choose a lesson to continue your learning path."}</p>
            {videos.length > 0 ? (
              <div className="lesson-list">
                {videos.map((lesson, index) => (
                  <button key={lesson.id} className={`lesson-button${activeLesson === index ? " is-active" : ""}`} onClick={() => selectLesson(index)}>
                    <span className="lesson-index">{detail.completedIds.includes(lesson.id) ? <Icon name="check" size={16} /> : String(index + 1).padStart(2, "0")}</span>
                    <span><strong>{lesson.title}</strong><small>{isArabic ? `الدرس ${index + 1}` : `Lesson ${index + 1}`}</small></span>
                    <time>{lesson.durationSeconds ? formatClock(lesson.durationSeconds) : ""}</time>
                  </button>
                ))}
              </div>
            ) : (
              <p style={{ marginTop: ".9rem" }}>{isArabic ? "لم تُضف دروس لهذا التدريب بعد." : "No lessons have been added yet."}</p>
            )}
          </section>
          <section className="training-content-panel">
            <h2>{isArabic ? "مرفقات العمل" : "Work resources"}</h2>
            <p>{isArabic ? "ملفات مرتبطة بالتدريب يمكنك تنزيلها." : "Files linked to this training that you can download."}</p>
            {resources.length > 0 ? (
              <div className="resource-list">
                {resources.map((resource) => (
                  <div className="resource-row" key={resource.id}>
                    <span className="resource-icon"><Icon name="file" size={17} /></span>
                    <span><strong>{resource.title}</strong><small>{resource.fileName}</small></span>
                    <button
                      type="button"
                      className="resource-download"
                      disabled={resourceBusyId === resource.id}
                      onClick={() => { void downloadResource(resource); }}
                      aria-label={isArabic ? `تنزيل ${resource.title}` : `Download ${resource.title}`}
                    >
                      <Icon name="download" size={17} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ marginTop: ".9rem" }}>{isArabic ? "لم تُضف مرفقات لهذا التدريب بعد." : "No resources have been added yet."}</p>
            )}
            {resourceError && <p className="modal-status" role="status">{resourceError}</p>}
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
            <div className="resource-row">
              <span className="resource-icon"><Icon name="video" size={17} /></span>
              <span><strong>{videos.length} {isArabic ? (videos.length === 1 ? "درس" : "دروس") : "lessons"}</strong><small>{duration || training.category}</small></span>
            </div>
            <div className="resource-row">
              <span className="resource-icon"><Icon name="file" size={17} /></span>
              <span><strong>{resources.length} {isArabic ? (resources.length === 1 ? "مرفق" : "مرفقات") : "resources"}</strong><small>{isArabic ? "متاحة للمتدربين المسجلين" : "Available to enrolled learners"}</small></span>
            </div>
          </div>
          {progressError && <p className="modal-status" role="status">{progressError}</p>}
          <button className="button" style={{ width: "100%", marginTop: "1.2rem" }} disabled={!activeVideo} onClick={() => { void openVideo(); }}>{isArabic ? "متابعة الدرس" : "Continue lesson"}<Icon name="arrow" size={15} /></button>
        </aside>
      </div>
      {videoOpen && activeVideo && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeVideo(); }}>
          <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="video-title">
            <div className="modal-head">
              <div><p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? `الدرس ${activeLesson + 1}` : `LESSON ${activeLesson + 1}`}</p><h2 id="video-title">{activeVideo.title}</h2></div>
              <button className="modal-close" onClick={closeVideo} aria-label={isArabic ? "إغلاق" : "Close"}><Icon name="close" /></button>
            </div>
            <div className="video-stage" style={{ minHeight: "220px", marginTop: "1rem" }}>
              {videoUrl ? (
                <video className="video-player" controls autoPlay playsInline src={videoUrl} onEnded={() => { void markComplete(); }} />
              ) : (
                <div className="video-placeholder">
                  <Icon name={videoLoading ? "clock" : "video"} size={32} />
                  <p>{videoLoading ? (isArabic ? "جارٍ تحميل الفيديو..." : "Loading video...") : (videoError || (isArabic ? "الفيديو غير متاح حالياً." : "This lesson's video isn't available right now."))}</p>
                </div>
              )}
            </div>
            <button className="button" disabled={progressBusy} onClick={() => { void markComplete(); }}>{progressBusy ? (isArabic ? "جارٍ الحفظ..." : "Saving…") : (isArabic ? "تحديد الدرس كمكتمل" : "Mark lesson complete")}<Icon name="check" size={16} /></button>
          </section>
        </div>
      )}
    </main>
  );
}

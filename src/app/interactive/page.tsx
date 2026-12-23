"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon, useVelix } from "@/components/site-chrome";

type InteractiveTraining = {
  id: string;
  title: string;
  category: string;
  description: string;
  durationMinutes: number | null;
  registrationUrl: string | null;
};

const artTones = ["blue", "cream", "lilac", "teal", "peach", "ink"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTrainings(payload: unknown): InteractiveTraining[] {
  if (!isRecord(payload) || !Array.isArray(payload.trainings)) return [];
  const trainings: InteractiveTraining[] = [];
  for (const item of payload.trainings) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") continue;
    trainings.push({
      id: item.id,
      title: item.title,
      category: typeof item.category === "string" ? item.category : "",
      description: typeof item.description === "string" ? item.description : "",
      durationMinutes: typeof item.duration_minutes === "number" ? item.duration_minutes : null,
      registrationUrl: typeof item.registration_url === "string" && item.registration_url ? item.registration_url : null,
    });
  }
  return trainings;
}

function formatDuration(minutes: number | null, isArabic: boolean) {
  if (!minutes || minutes < 1) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return isArabic ? `${hours} س ${rest} د` : `${hours}h ${rest}m`;
  if (hours) return isArabic ? `${hours} ساعة` : `${hours}h`;
  return isArabic ? `${rest} دقيقة` : `${rest}m`;
}

export default function InteractiveTrainingPage() {
  const { isArabic } = useVelix();
  const [query, setQuery] = useState("");
  const [trainings, setTrainings] = useState<InteractiveTraining[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch("/api/trainings?kind=interactive");
        const result: unknown = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) {
          setError(isArabic ? "تعذر تحميل التدريبات التفاعلية. حاول مرة أخرى." : "We couldn't load interactive training. Try again.");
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

  const courses = useMemo(
    () => trainings.filter((course) => `${course.title} ${course.category} ${course.description}`.toLowerCase().includes(query.trim().toLowerCase())),
    [trainings, query],
  );
  const hasQuery = query.trim().length > 0;

  return (
    <main id="main-content">
      <section className="catalog-section">
        <div className="catalog-tools">
          <p className="catalog-count">{loading ? "..." : isArabic ? `${courses.length} تدريبات تفاعلية` : `${courses.length} interactive trainings`}</p>
          <label className="search-field">
            <Icon name="search" size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? "ابحث عن تدريب" : "Search training"} aria-label={isArabic ? "ابحث عن تدريب" : "Search training"} />
          </label>
        </div>
        {!loading && !error && (
          <div className="course-grid">
            {courses.map((course, index) => {
              const duration = formatDuration(course.durationMinutes, isArabic);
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
                      <span className="course-duration"><Icon name="clock" size={15} />{duration || (isArabic ? "المدة تُعلن قريباً" : "Duration to be announced")}</span>
                      {course.registrationUrl ? (
                        <a className="button button-small" href={course.registrationUrl} target="_blank" rel="noreferrer">{isArabic ? "سجّل الآن" : "Register"}<Icon name="arrow" size={14} /></a>
                      ) : (
                        <span className="disabled-link" title={isArabic ? "سيُتاح بعد إعداد رابط التسجيل" : "Available when the registration link is configured"}>{isArabic ? "رابط التسجيل قريباً" : "Registration link pending"}</span>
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
        {!loading && !error && courses.length === 0 && (
          <div className="empty-state">
            <h2>{hasQuery ? (isArabic ? "لا توجد نتائج مطابقة" : "No matching training") : (isArabic ? "لا توجد تدريبات تفاعلية متاحة حالياً" : "No interactive training is available yet")}</h2>
            <p>{hasQuery ? (isArabic ? "جرّب كلمة بحث أخرى." : "Try another search term.") : (isArabic ? "عد قريباً لاكتشاف التدريبات الجديدة." : "Check back soon for new training.")}</p>
          </div>
        )}
      </section>
    </main>
  );
}

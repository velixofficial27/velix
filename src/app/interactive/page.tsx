"use client";

import { useMemo, useState } from "react";
import { Icon, useVelix } from "@/components/site-chrome";
import { interactiveCourses } from "@/lib/courses";

export default function InteractiveTrainingPage() {
  const { isArabic } = useVelix();
  const [query, setQuery] = useState("");
  const courses = useMemo(
    () => interactiveCourses.filter((course) => `${course.title} ${course.category} ${course.description}`.toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  return (
    <main id="main-content">
      <section className="catalog-section">
        <div className="catalog-tools">
          <p className="catalog-count">{isArabic ? `${courses.length} تدريبات تفاعلية` : `${courses.length} interactive trainings`}</p>
          <label className="search-field">
            <Icon name="search" size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? "ابحث عن تدريب" : "Search training"} aria-label={isArabic ? "ابحث عن تدريب" : "Search training"} />
          </label>
        </div>
        <div className="course-grid">
          {courses.map((course, index) => (
            <article className="course-card" key={course.id}>
              <div className={`course-art course-art-${["blue", "cream", "lilac"][index % 3]}`}>
                <span className="course-art-title">{isArabic ? ["مختبر التفكير التصميمي", "التواصل المهني", "تخطيط المشاريع"][index % 3] : course.title}</span>
                <span className="course-symbol" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <div className="course-card-body">
                <div className="course-meta"><span>{isArabic ? "مفتوح للجميع" : "Open to everyone"}</span></div>
                <h2>{isArabic ? ["مختبر التفكير التصميمي", "التواصل المهني", "تخطيط المشاريع"][index % 3] : course.title}</h2>
                <p>{isArabic ? "تدريب عملي موجّه يساعدك على تطبيق أفكار جديدة والتعلّم مع الآخرين." : course.description}</p>
                <div className="course-card-footer">
                  <span className="course-duration"><Icon name="clock" size={15} />{isArabic ? "المدة" : course.duration}</span>
                  {course.formUrl ? (
                    <a className="button button-small" href={course.formUrl} target="_blank" rel="noreferrer">{isArabic ? "سجّل الآن" : "Register"}<Icon name="arrow" size={14} /></a>
                  ) : (
                    <span className="disabled-link" title={isArabic ? "سيُتاح بعد إعداد رابط التسجيل" : "Available when the registration link is configured"}>{isArabic ? "رابط التسجيل قريباً" : "Registration link pending"}</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
        {courses.length === 0 && <div className="empty-state"><h2>{isArabic ? "لا توجد نتائج مطابقة" : "No matching training"}</h2><p>{isArabic ? "جرّب كلمة بحث أخرى." : "Try another search term."}</p></div>}
      </section>
    </main>
  );
}

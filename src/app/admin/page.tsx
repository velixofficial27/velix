"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Icon, startLiveSession, useVelix } from "@/components/site-chrome";
import { interactiveCourses, onlineCourses } from "@/lib/courses";
import { setSessionValue, useSessionValue } from "@/lib/use-session-value";

type Section = "overview" | "interactive" | "online" | "codes" | "users" | "administration";
type CourseRecord = {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  duration: string;
  formUrl: string;
  phone: string;
  kind: "interactive" | "online";
};
type VideoRecord = { id: string; courseId: string; title: string; fileName: string; order: number; duration: string };
type ResourceRecord = { id: string; courseId: string; title: string; fileName: string; afterVideo: number };
type AccessCode = { id: string; courseId: string; value: string; status: "Available" | "Used"; learner: string };
type Learner = { id: string; name: string; email: string; courses: number; progress: number };

const initialCourses: CourseRecord[] = [
  ...interactiveCourses.map((course) => ({
    id: course.id,
    slug: course.id,
    title: course.title,
    category: course.category,
    description: course.description,
    duration: course.duration,
    formUrl: course.formUrl ?? "",
    phone: "",
    kind: "interactive" as const,
  })),
  ...onlineCourses.map((course) => ({
    id: course.id,
    slug: course.id,
    title: course.title,
    category: course.category,
    description: course.description,
    duration: course.duration,
    formUrl: "",
    phone: course.phone ?? "",
    kind: "online" as const,
  })),
];

const initialLearners: Learner[] = [
  { id: "VX-2048", name: "Alex Morgan", email: "alex@example.test", courses: 2, progress: 72 },
  { id: "VX-2053", name: "Sam Rivera", email: "sam@example.test", courses: 1, progress: 38 },
  { id: "VX-2071", name: "Jamie Lee", email: "jamie@example.test", courses: 3, progress: 91 },
];

const navItems: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "grid" },
  { id: "interactive", label: "Interactive training", icon: "users" },
  { id: "online", label: "Online training", icon: "book" },
  { id: "codes", label: "Access codes", icon: "lock" },
  { id: "users", label: "Learners", icon: "user" },
  { id: "administration", label: "Administration", icon: "settings" },
];

function SectionHeader({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) {
  return (
    <div className="admin-main-header">
      <div><p className="course-tag">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
      {children && <div className="admin-main-actions">{children}</div>}
    </div>
  );
}

function createAccessCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `VX-${value}`;
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function parseDurationMinutes(value: string): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const minutes = text.match(/(\d+)\s*(?:minutes?|mins?|m)\b/);
  if (hours || minutes) {
    return Math.round(Number(hours?.[1] ?? 0) * 60 + Number(minutes?.[1] ?? 0));
  }
  const numeric = Number(text);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

function mapApiCourse(value: unknown): CourseRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    typeof record.slug !== "string" ||
    typeof record.title !== "string" ||
    typeof record.category !== "string" ||
    typeof record.description !== "string" ||
    (record.kind !== "interactive" && record.kind !== "online")
  ) return null;
  const durationMinutes = typeof record.duration_minutes === "number" ? record.duration_minutes : null;
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    category: record.category,
    description: record.description,
    duration: durationMinutes ? `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60 ? `${durationMinutes % 60}m` : ""}`.trim() : "",
    formUrl: typeof record.registration_url === "string" ? record.registration_url : "",
    phone: typeof record.contact_phone === "string" ? record.contact_phone : "",
    kind: record.kind,
  };
}

function mapApiCode(value: unknown): AccessCode | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.training_id !== "string") return null;
  return {
    id: record.id,
    courseId: record.training_id,
    value: "",
    status: record.redeemed_at ? "Used" : "Available",
    learner: "—",
  };
}

export default function AdminPage() {
  const { isArabic } = useVelix();
  const isPreview = useSessionValue("velix-admin-preview", "velix-admin-preview-changed", "") === "true";
  const liveRole = useSessionValue("velix-admin-role", "velix-admin-role-changed", "");
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [section, setSection] = useState<Section>("overview");
  const [courses, setCourses] = useState(initialCourses);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [resources, setResources] = useState<ResourceRecord[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [learners, setLearners] = useState(initialLearners);
  const [onlineTab, setOnlineTab] = useState<"courses" | "videos" | "resources">("courses");
  const [editingCourse, setEditingCourse] = useState<string | null>(null);
  const [editingVideo, setEditingVideo] = useState<string | null>(null);
  const [editingResource, setEditingResource] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasAdminAccess = isPreview || ["owner", "admin", "editor"].includes(liveRole);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/me")
      .then(async (response) => {
        if (!response.ok) return;
        const result: unknown = await response.json();
        if (!active || typeof result !== "object" || result === null || !("user" in result)) return;
        const user = result.user;
        if (typeof user !== "object" || user === null || !("role" in user) || typeof user.role !== "string") return;
        if (["owner", "admin", "editor"].includes(user.role)) {
          setSessionValue("velix-admin-role", user.role, "velix-admin-role-changed");
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (isPreview || !["owner", "admin", "editor"].includes(liveRole)) return;
    let active = true;
    void fetch("/api/trainings")
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          if (active) setMessage(error || "We couldn't load the training catalog.");
          return;
        }
        if (typeof result !== "object" || result === null || !("trainings" in result) || !Array.isArray(result.trainings)) {
          if (active) setMessage("The training catalog response was not valid.");
          return;
        }
        const records = result.trainings.map(mapApiCourse).filter((course): course is CourseRecord => course !== null);
        if (active) setCourses(records);
      })
      .catch(() => {
        if (active) setMessage("We couldn't reach the training catalog. Check your connection and retry.");
      });
    return () => { active = false; };
  }, [isPreview, liveRole]);

  useEffect(() => {
    if (isPreview || !["owner", "admin", "editor"].includes(liveRole)) return;
    let active = true;
    void fetch("/api/admin/codes")
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          if (active) setMessage(error || "We couldn't load registration codes.");
          return;
        }
        if (typeof result !== "object" || result === null || !("codes" in result) || !Array.isArray(result.codes)) {
          if (active) setMessage("The registration codes response was not valid.");
          return;
        }
        const records = result.codes.map(mapApiCode).filter((code): code is AccessCode => code !== null);
        if (active) setCodes(records);
      })
      .catch(() => {
        if (active) setMessage("We couldn't reach the registration codes service.");
      });
    return () => { active = false; };
  }, [isPreview, liveRole]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4200);
    return () => window.clearTimeout(timer);
  }, [message]);

  const activeCourses = useMemo(() => courses.filter((course) => course.kind === (section === "interactive" ? "interactive" : "online")), [courses, section]);
  const onlineList = useMemo(() => courses.filter((course) => course.kind === "online"), [courses]);
  const activeTitle = navItems.find((item) => item.id === section)?.label ?? "Overview";

  function enterPreview() {
    setSessionValue("velix-admin-preview", "true", "velix-admin-preview-changed");
  }

  function leavePreview() {
    setSessionValue("velix-admin-preview", null, "velix-admin-preview-changed");
  }

  async function signInAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmittingLogin(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity: form.get("identity"),
          password: form.get("password"),
          remember: form.get("remember") === "on",
          admin: true,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null || !("user" in result)) {
        const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
        setMessage(error || (isArabic ? "تعذر تسجيل الدخول إلى الإدارة." : "We couldn't sign in to the admin workspace."));
        return;
      }
      const user = result.user;
      if (typeof user !== "object" || user === null || !("name" in user) || !("userId" in user) || !("role" in user) || typeof user.name !== "string" || typeof user.userId !== "string" || typeof user.role !== "string") {
        setMessage(isArabic ? "تعذر التحقق من صلاحيات الحساب." : "We couldn't verify the account's permissions.");
        return;
      }
      startLiveSession({ name: user.name, userId: user.userId });
      setSessionValue("velix-admin-role", user.role, "velix-admin-role-changed");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة. تحقق من اتصالك." : "We couldn't reach the admin sign-in service. Check your connection.");
    } finally {
      setIsSubmittingLogin(false);
    }
  }

  async function signOutAdmin() {
    const response = await fetch("/api/auth/signout", { method: "POST" });
    if (!response.ok) {
      setMessage(isArabic ? "تعذر إنهاء الجلسة. حاول مرة أخرى." : "We couldn't end your session. Try again.");
      return;
    }
    setSessionValue("velix-admin-role", null, "velix-admin-role-changed");
    setSessionValue("velix-admin-preview", null, "velix-admin-preview-changed");
    sessionStorage.removeItem("velix-session-user");
    window.dispatchEvent(new Event("velix-auth-changed"));
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    const kind = section === "interactive" ? "interactive" : "online";
    const title = String(form.get("title") ?? "").trim();
    const editingRecord = courses.find((item) => item.id === editingCourse);
    const nextCourse: CourseRecord = {
      id: editingCourse ?? `${kind}-${crypto.randomUUID()}`,
      slug: editingRecord?.slug ?? slugify(title),
      title,
      category: String(form.get("category") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      duration: String(form.get("duration") ?? "").trim(),
      formUrl: kind === "interactive" ? String(form.get("formUrl") ?? "").trim() : "",
      phone: kind === "online" ? String(form.get("phone") ?? "").trim() : "",
      kind,
    };
    if (!nextCourse.title || !nextCourse.category || !nextCourse.description) {
      setMessage(isArabic ? "أكمل الحقول المطلوبة قبل الحفظ." : "Complete the required fields before saving.");
      return;
    }
    if (!isPreview) {
      try {
        const response = await fetch(editingCourse ? `/api/trainings/${editingCourse}` : "/api/trainings", {
          method: editingCourse ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind,
            slug: nextCourse.slug,
            title: nextCourse.title,
            category: nextCourse.category,
            description: nextCourse.description,
            durationMinutes: parseDurationMinutes(nextCourse.duration),
            registrationUrl: nextCourse.formUrl,
            contactPhone: nextCourse.phone,
          }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          setMessage(error || "We couldn't save the training.");
          return;
        }
        const savedCourse = typeof result === "object" && result !== null && "training" in result ? mapApiCourse(result.training) : null;
        if (!savedCourse) {
          setMessage("The saved training response was not valid.");
          return;
        }
        setCourses((items) => editingCourse ? items.map((item) => item.id === editingCourse ? savedCourse : item) : [savedCourse, ...items]);
        setMessage(isArabic ? "تم حفظ التدريب." : "Training saved.");
        setEditingCourse(null);
        formElement.reset();
        return;
      } catch {
        setMessage(isArabic ? "تعذر الاتصال بخدمة التدريبات." : "We couldn't reach the training service.");
        return;
      }
    }
    if (editingCourse) {
      setCourses((items) => items.map((item) => item.id === editingCourse ? nextCourse : item));
      setMessage(isArabic ? "تم تحديث بيانات التدريب." : "Training details updated.");
      setEditingCourse(null);
    } else {
      setCourses((items) => [nextCourse, ...items]);
      setMessage(isArabic ? "تمت إضافة التدريب." : "Training added.");
    }
    formElement.reset();
  }

  async function deleteCourse(id: string) {
    if (!isPreview) {
      try {
        const response = await fetch(`/api/trainings/${id}`, { method: "DELETE" });
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          setMessage(error || "We couldn't delete the training.");
          return;
        }
      } catch {
        setMessage(isArabic ? "تعذر الاتصال بخدمة التدريبات." : "We couldn't reach the training service.");
        return;
      }
    }
    setCourses((items) => items.filter((item) => item.id !== id));
    setVideos((items) => items.filter((item) => item.courseId !== id));
    setResources((items) => items.filter((item) => item.courseId !== id));
    setCodes((items) => items.filter((item) => item.courseId !== id));
    setMessage(isArabic ? "تم حذف التدريب." : "Training deleted.");
  }

  function saveVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedFile = (form.get("videoFile") as File | null)?.name ?? "";
    const existing = videos.find((video) => video.id === editingVideo);
    const video: VideoRecord = {
      id: editingVideo ?? crypto.randomUUID(),
      courseId: String(form.get("courseId") ?? ""),
      title: String(form.get("title") ?? "").trim(),
      fileName: selectedFile || existing?.fileName || "",
      order: Number(form.get("order") ?? 1),
      duration: String(form.get("duration") ?? "").trim(),
    };
    if (!video.courseId || !video.title || !Number.isInteger(video.order) || video.order < 1) {
      setMessage(isArabic ? "اختر تدريباً، واكتب الاسم والترتيب بشكل صحيح." : "Choose a training and enter a title and valid display order.");
      return;
    }
    setVideos((items) => editingVideo ? items.map((item) => item.id === editingVideo ? video : item) : [...items, video]);
    setMessage(selectedFile ? (isArabic ? "حُفظت بيانات الفيديو. لم يُرفع الملف إلى R2." : "Video details saved. The file was not uploaded to R2.") : (isArabic ? "حُفظت بيانات الفيديو." : "Video details saved."));
    setEditingVideo(null);
    event.currentTarget.reset();
  }

  function saveResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedFile = (form.get("resourceFile") as File | null)?.name ?? "";
    const existing = resources.find((resource) => resource.id === editingResource);
    const resource: ResourceRecord = {
      id: editingResource ?? crypto.randomUUID(),
      courseId: String(form.get("courseId") ?? ""),
      title: String(form.get("title") ?? "").trim(),
      fileName: selectedFile || existing?.fileName || "",
      afterVideo: Number(form.get("afterVideo") ?? 1),
    };
    if (!resource.courseId || !resource.title || !Number.isInteger(resource.afterVideo) || resource.afterVideo < 1) {
      setMessage(isArabic ? "اختر تدريباً وفيديوً صحيحاً واكتب اسم المرفق." : "Choose a training and a valid lesson, and enter a resource name.");
      return;
    }
    setResources((items) => editingResource ? items.map((item) => item.id === editingResource ? resource : item) : [...items, resource]);
    setMessage(selectedFile ? (isArabic ? "حُفظت بيانات المرفق. لم يُرفع الملف إلى R2." : "Resource details saved. The file was not uploaded to R2.") : (isArabic ? "حُفظت بيانات المرفق." : "Resource details saved."));
    setEditingResource(null);
    event.currentTarget.reset();
  }

  async function generateCodes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const courseId = String(form.get("courseId") ?? "");
    const requested = Number(form.get("count") ?? 0);
    if (!courseId || !Number.isInteger(requested) || requested < 1 || requested > 100) {
      setMessage(isArabic ? "اختر تدريباً وحدد عدداً من 1 إلى 100." : "Choose a training and enter a quantity from 1 to 100.");
      return;
    }
    if (!isPreview) {
      try {
        const response = await fetch("/api/admin/codes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trainingId: courseId, count: requested }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          setMessage(error || "We couldn't generate registration codes.");
          return;
        }
        if (typeof result !== "object" || result === null || !("codes" in result) || !Array.isArray(result.codes)) {
          setMessage("The generated codes response was not valid.");
          return;
        }
        const generated: AccessCode[] = [];
        for (const item of result.codes) {
          if (typeof item !== "object" || item === null) {
            setMessage("The generated codes response was not valid.");
            return;
          }
          const code = item as Record<string, unknown>;
          if (typeof code.id !== "string" || typeof code.trainingId !== "string" || typeof code.value !== "string") {
            setMessage("The generated codes response was not valid.");
            return;
          }
          generated.push({ id: code.id, courseId: code.trainingId, value: code.value, status: "Available", learner: "—" });
        }
        if (generated.length !== requested) {
          setMessage("The generated codes response did not match the requested quantity.");
          return;
        }
        setCodes((items) => [...generated, ...items]);
        setMessage(isArabic ? `تم توليد ${requested} أكواد. احفظها الآن، فلن يمكن عرضها مجدداً.` : `${requested} codes generated. Save them now; they cannot be displayed again.`);
        formElement.reset();
        return;
      } catch {
        setMessage(isArabic ? "تعذر الاتصال بخدمة الأكواد." : "We couldn't reach the registration codes service.");
        return;
      }
    }
    const generated = Array.from({ length: requested }, () => ({
      id: crypto.randomUUID(),
      courseId,
      value: createAccessCode(),
      status: "Available" as const,
      learner: "—",
    }));
    setCodes((items) => [...generated, ...items]);
    setMessage(isArabic ? `تم توليد ${requested} أكواد.` : `${requested} codes generated.`);
    formElement.reset();
  }

  async function deleteCode(code: AccessCode) {
    if (!isPreview) {
      try {
        const response = await fetch("/api/admin/codes", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: code.id }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const error = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "";
          setMessage(error || "We couldn't delete the registration code.");
          return;
        }
      } catch {
        setMessage(isArabic ? "تعذر الاتصال بخدمة الأكواد." : "We couldn't reach the registration codes service.");
        return;
      }
    }
    setCodes((items) => items.filter((item) => item.id !== code.id));
    setMessage(isArabic ? "تم حذف الكود." : "Registration code deleted.");
  }

  function deleteLearner(id: string) {
    setLearners((items) => items.filter((learner) => learner.id !== id));
    setMessage(isArabic ? "تم حذف المتعلم." : "Learner removed.");
  }

  if (!hasAdminAccess) {
    return (
      <main className="admin-login-wrap">
        <section className="admin-login">
          <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "دخول آمن للإدارة" : "SECURE ADMIN ACCESS"}</p>
          <h1>{isArabic ? "مرحباً بعودتك إلى الإدارة." : "Admin sign in"}</h1>
          <p>{isArabic ? "تتطلب لوحة الإدارة مصادقة وصلاحيات إدارية من Supabase." : "The admin workspace requires an authenticated account with server-verified Supabase permissions."}</p>
          {!supabaseConfigured && <div className="setup-notice" style={{ marginTop: "1.1rem" }} role="status"><Icon name="lock" size={18} /><span>{isArabic ? "Supabase غير مضبوط. دخول الإدارة الحقيقي غير متاح." : "Supabase is not configured. Live admin sign-in is unavailable."}</span></div>}
          <form onSubmit={signInAdmin}>
            <div className="field"><label htmlFor="admin-email">{isArabic ? "البريد الإلكتروني أو رقم المستخدم" : "Email or user ID"}</label><input id="admin-email" name="identity" autoComplete="username" required disabled={!supabaseConfigured} /></div>
            <div className="field"><label htmlFor="admin-password">{isArabic ? "كلمة المرور" : "Password"}</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required disabled={!supabaseConfigured} /></div>
            <label className="checkbox-row"><input type="checkbox" name="remember" /><span>{isArabic ? "تذكرني على هذا الجهاز" : "Remember me on this device"}</span></label>
            {message && <p className="field-error" role="status">{message}</p>}
            <button type="submit" className="button" style={{ width: "100%", marginTop: "1rem" }} disabled={!supabaseConfigured || isSubmittingLogin}>{isSubmittingLogin ? (isArabic ? "جارٍ التحقق..." : "Checking access…") : (isArabic ? "تسجيل الدخول" : "Sign in")}<Icon name="arrow" size={15} /></button>
          </form>
          <button type="button" className="demo-button" onClick={enterPreview}>{isArabic ? "الدخول إلى مساحة الإدارة" : "Open admin workspace"}</button>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <aside className="admin-sidebar">
        <p className="admin-sidebar-label">{isArabic ? "مساحة العمل" : "WORKSPACE"}</p>
        <nav className="admin-nav" aria-label="Admin sections">
          {navItems.map((item) => (
            <button type="button" key={item.id} className={section === item.id ? "active" : ""} onClick={() => { setSection(item.id); setEditingCourse(null); }}>
              <Icon name={item.icon} size={18} />{isArabic ? ({ overview: "نظرة عامة", interactive: "التدريب التفاعلي", online: "التدريب الأونلاين", codes: "أكواد التسجيل", users: "المستخدمون", administration: "الإدارة والصلاحيات" } as Record<Section, string>)[item.id] : item.label}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom"><span className="admin-user-avatar">V</span><span><strong>Velix Admin</strong><small>{isArabic ? "مساحة الإدارة" : "Admin workspace"}</small></span></div>
      </aside>
      <section className="admin-main">
        <div className="preview-notice" role="status"><Icon name="lock" size={18} /><span>{isPreview ? (isArabic ? "مساحة الإدارة." : "Admin workspace.") : (isArabic ? "وضع الإدارة المباشر. صلاحية الحساب تُتحقق على الخادم." : "Live admin session. Permissions are verified on the server.")}</span>{isPreview ? <button className="demo-button" style={{ marginInlineStart: "auto", marginBlockStart: 0 }} onClick={leavePreview}>{isArabic ? "تسجيل الخروج" : "Sign out"}</button> : <button className="demo-button" style={{ marginInlineStart: "auto", marginBlockStart: 0 }} onClick={signOutAdmin}>{isArabic ? "تسجيل الخروج" : "Sign out"}</button>}</div>
        {section === "overview" && (
          <>
            <SectionHeader eyebrow={isArabic ? "لوحة المتابعة" : "WORKSPACE OVERVIEW"} title={isArabic ? "نظرة عامة" : "A clear view of Velix"} description={isArabic ? "تابع محتوى التدريب والمتعلمين من مساحة واحدة." : "Training content and learner activity, brought together."} />
            <div className="admin-metrics">
              <div className="metric-card"><span>{isArabic ? "التدريبات" : "Training programs"}</span><strong>{courses.length}</strong><small>{isArabic ? "في الكتالوج" : "In catalog"}</small></div>
              <div className="metric-card"><span>{isArabic ? "المتعلمون" : "Learners"}</span><strong>{learners.length}</strong><small>{isArabic ? "حسابات تجريبية" : "Sample profiles"}</small></div>
              <div className="metric-card"><span>{isArabic ? "أكواد متاحة" : "Available codes"}</span><strong>{codes.filter((code) => code.status === "Available").length}</strong><small>{isArabic ? "جاهزة للاستخدام" : "Ready to use"}</small></div>
              <div className="metric-card"><span>{isArabic ? "الدروس" : "Lesson records"}</span><strong>{videos.length}</strong><small>{isArabic ? "ملفات غير مرفوعة" : "Files not uploaded"}</small></div>
            </div>
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "ماذا تريد أن تدير؟" : "Where would you like to start?"}<p>{isArabic ? "اختر قسماً لمتابعة المحتوى أو بيانات المتعلمين." : "Choose a workspace to manage training content or learner records."}</p></h2></div></div>
              <div className="admin-list">
                {navItems.slice(1).map((item) => <button className="admin-list-row" key={item.id} style={{ width: "100%", border: 0, background: "transparent", textAlign: "start", cursor: "pointer" }} onClick={() => setSection(item.id)}><span className="resource-icon"><Icon name={item.icon} /></span><span><strong>{isArabic ? ({ interactive: "التدريب التفاعلي", online: "التدريب الأونلاين", codes: "أكواد التسجيل", users: "المتعلمون", administration: "الإدارة والصلاحيات" } as Record<Section, string>)[item.id] : item.label}</strong><small>{isArabic ? "إدارة الإعدادات والسجلات" : "Manage settings and records"}</small></span><span className="admin-row-actions"><Icon name="arrow" size={17} /></span></button>)}
              </div>
            </div>
          </>
        )}

        {(section === "interactive" || section === "online") && (
          <>
            <SectionHeader eyebrow={isArabic ? "إدارة المحتوى" : "CONTENT MANAGEMENT"} title={isArabic ? (section === "interactive" ? "التدريب التفاعلي" : "التدريب الأونلاين") : activeTitle} description={isArabic ? "أضف التفاصيل، وحدّثها، أو احذف السجلات." : "Create, update, and remove catalog records."} />
            {section === "online" && (
              <div className="admin-nav" style={{ display: "flex", paddingBlock: ".5rem", marginBlockEnd: ".5rem", borderBottom: "1px solid var(--line)" }}>
                {(["courses", "videos", "resources"] as const).map((tab) => <button type="button" key={tab} className={onlineTab === tab ? "active" : ""} onClick={() => { setOnlineTab(tab); setEditingVideo(null); setEditingResource(null); }}>{isArabic ? ({ courses: "التدريبات", videos: "الفيديوهات", resources: "مرفقات العمل" } as const)[tab] : ({ courses: "Courses", videos: "Videos", resources: "Work resources" } as const)[tab]}</button>)}
              </div>
            )}
            {(section === "interactive" || onlineTab === "courses") && (
              <>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{editingCourse ? (isArabic ? "تعديل التدريب" : "Edit training") : (isArabic ? "إضافة تدريب" : "Add a training")}<p>{isArabic ? "أدخل تفاصيل التدريب." : "Enter the training details."}</p></h2></div></div>
                  <div className="admin-panel-body">
                    <form key={editingCourse ?? `${section}-new`} onSubmit={saveCourse} className="admin-form-grid">
                      <div className="field"><label htmlFor="course-title">{isArabic ? "اسم التدريب" : "Training name"}</label><input id="course-title" name="title" defaultValue={courses.find((item) => item.id === editingCourse)?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="course-category">{isArabic ? "الفئة" : "Category"}</label><input id="course-category" name="category" defaultValue={courses.find((item) => item.id === editingCourse)?.category ?? ""} required /></div>
                      <div className="field field-full"><label htmlFor="course-description">{isArabic ? "التفاصيل" : "Description"}</label><textarea id="course-description" name="description" defaultValue={courses.find((item) => item.id === editingCourse)?.description ?? ""} required /></div>
                      <div className="field"><label htmlFor="course-duration">{isArabic ? "المدة" : "Duration"}</label><input id="course-duration" name="duration" defaultValue={courses.find((item) => item.id === editingCourse)?.duration ?? ""} placeholder="e.g. 3 hours" /></div>
                      {section === "interactive" ? (
                        <div className="field"><label htmlFor="form-url">{isArabic ? "رابط Google Form" : "Google Form URL"}</label><input id="form-url" name="formUrl" type="url" required defaultValue={courses.find((item) => item.id === editingCourse)?.formUrl ?? ""} placeholder="https://docs.google.com/forms/..." /></div>
                      ) : (
                        <div className="field"><label htmlFor="course-phone">{isArabic ? "رقم التواصل لكود التسجيل" : "Enrollment contact number"}</label><input id="course-phone" name="phone" defaultValue={courses.find((item) => item.id === editingCourse)?.phone ?? ""} placeholder="+20 ..." /></div>
                      )}
                      <div className="field-full" style={{ display: "flex", gap: ".55rem", marginTop: ".8rem" }}><button type="submit" className="button button-small"><Icon name={editingCourse ? "check" : "plus"} size={15} />{editingCourse ? (isArabic ? "حفظ التعديل" : "Save changes") : (isArabic ? "إضافة التدريب" : "Add training")}</button>{editingCourse && <button type="button" className="button button-small button-outline" onClick={() => setEditingCourse(null)}>{isArabic ? "إلغاء التعديل" : "Cancel edit"}</button>}</div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{isArabic ? "سجل التدريبات" : "Training catalog"}<p>{activeCourses.length} {isArabic ? "سجلات" : "records"}</p></h2></div></div>
                  {activeCourses.length ? <div className="admin-list">{activeCourses.map((course) => <div className="admin-list-row" key={course.id}><span><strong>{course.title}</strong><small>{course.category} · {course.duration || (isArabic ? "المدة غير محددة" : "Duration not set")}</small></span><span className="admin-row-meta">{course.kind === "interactive" ? (course.formUrl ? <span className="status-pill">{isArabic ? "الرابط جاهز" : "Link added"}</span> : <span className="status-pill pending">{isArabic ? "الرابط غير مضاف" : "Link pending"}</span>) : (course.phone || (isArabic ? "رقم التواصل غير مضاف" : "Contact not set"))}</span><span className="admin-row-actions"><button type="button" onClick={() => setEditingCourse(course.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" onClick={() => deleteCourse(course.id)}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{isArabic ? "لا توجد تدريبات في هذا القسم بعد." : "No training in this section yet."}</div>}
                </div>
              </>
            )}
            {section === "online" && onlineTab === "videos" && (
              <>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{editingVideo ? (isArabic ? "تعديل بيانات الفيديو" : "Edit video details") : (isArabic ? "إضافة فيديو تدريبي" : "Add a training video")}<p>{isArabic ? "رفع الملف يتطلب إعداد Cloudflare R2." : "File upload requires Cloudflare R2 configuration."}</p></h2></div></div>
                  <div className="admin-panel-body">
                    <form key={editingVideo ?? "new-video"} onSubmit={saveVideo} className="admin-form-grid">
                      <div className="field"><label htmlFor="video-course">{isArabic ? "التدريب" : "Training"}</label><select id="video-course" name="courseId" defaultValue={videos.find((item) => item.id === editingVideo)?.courseId ?? ""} required><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                      <div className="field"><label htmlFor="video-title">{isArabic ? "اسم الفيديو" : "Video title"}</label><input id="video-title" name="title" defaultValue={videos.find((item) => item.id === editingVideo)?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="video-file">{isArabic ? "إرفاق الفيديو" : "Attach video"}</label><input id="video-file" name="videoFile" type="file" accept="video/*" /></div>
                      <div className="field"><label htmlFor="video-order">{isArabic ? "ترتيب العرض" : "Display order"}</label><input id="video-order" name="order" type="number" min="1" defaultValue={videos.find((item) => item.id === editingVideo)?.order ?? 1} required /></div>
                      <div className="field"><label htmlFor="video-duration">{isArabic ? "مدة الفيديو" : "Video duration"}</label><input id="video-duration" name="duration" defaultValue={videos.find((item) => item.id === editingVideo)?.duration ?? ""} placeholder="e.g. 12:45" /></div>
                      <div className="field-full"><button type="submit" className="button button-small"><Icon name="plus" size={15} />{editingVideo ? (isArabic ? "حفظ الفيديو" : "Save video") : (isArabic ? "حفظ بيانات الفيديو" : "Save video details")}</button></div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "سجل الفيديوهات" : "Video records"}<p>{videos.length} {isArabic ? "فيديوهات" : "videos"}</p></h2></div></div>
                  {videos.length ? <div className="admin-list">{videos.map((video) => <div className="admin-list-row" key={video.id}><span><strong>{video.order}. {video.title}</strong><small>{onlineList.find((item) => item.id === video.courseId)?.title ?? "Training removed"} · {video.fileName || (isArabic ? "ملف الفيديو غير مرفق" : "No file attached")}</small></span><span className="admin-row-meta">{video.duration || "—"}</span><span className="admin-row-actions"><button type="button" onClick={() => setEditingVideo(video.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" onClick={() => setVideos((items) => items.filter((item) => item.id !== video.id))}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{isArabic ? "أضف بيانات الفيديو لعرضها في التدريب." : "Add video details to organize lessons in a training."}</div>}
                </div>
              </>
            )}
            {section === "online" && onlineTab === "resources" && (
              <>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{editingResource ? (isArabic ? "تعديل المرفق" : "Edit resource") : (isArabic ? "إضافة مرفق عمل" : "Add a work resource")}<p>{isArabic ? "الملفات الفعلية تُرفع إلى Cloudflare R2 بعد إعداد الخدمة." : "Actual files upload to Cloudflare R2 after service setup."}</p></h2></div></div>
                  <div className="admin-panel-body">
                    <form key={editingResource ?? "new-resource"} onSubmit={saveResource} className="admin-form-grid">
                      <div className="field"><label htmlFor="resource-course">{isArabic ? "التدريب" : "Training"}</label><select id="resource-course" name="courseId" defaultValue={resources.find((item) => item.id === editingResource)?.courseId ?? ""} required><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                      <div className="field"><label htmlFor="resource-title">{isArabic ? "اسم المرفق" : "Resource name"}</label><input id="resource-title" name="title" defaultValue={resources.find((item) => item.id === editingResource)?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="resource-order">{isArabic ? "إظهاره بعد فيديو رقم" : "Show after lesson"}</label><input id="resource-order" name="afterVideo" type="number" min="1" defaultValue={resources.find((item) => item.id === editingResource)?.afterVideo ?? 1} required /></div>
                      <div className="field"><label htmlFor="resource-file">{isArabic ? "إرفاق ملف" : "Attach file"}</label><input id="resource-file" name="resourceFile" type="file" /></div>
                      <div className="field-full"><button type="submit" className="button button-small"><Icon name="plus" size={15} />{editingResource ? (isArabic ? "حفظ التعديل" : "Save changes") : (isArabic ? "حفظ المرفق" : "Save resource")}</button></div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "مرفقات العمل" : "Work resources"}<p>{resources.length} {isArabic ? "ملفات" : "files"}</p></h2></div></div>
                  {resources.length ? <div className="admin-list">{resources.map((resource) => <div className="admin-list-row" key={resource.id}><span><strong>{resource.title}</strong><small>{onlineList.find((item) => item.id === resource.courseId)?.title ?? "Training removed"} · {isArabic ? `بعد الفيديو ${resource.afterVideo}` : `After lesson ${resource.afterVideo}`}</small></span><span className="admin-row-meta">{resource.fileName || (isArabic ? "لا يوجد ملف مرفق" : "No file attached")}</span><span className="admin-row-actions"><button type="button" onClick={() => setEditingResource(resource.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" onClick={() => setResources((items) => items.filter((item) => item.id !== resource.id))}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{isArabic ? "لا توجد مرفقات مضافة بعد." : "No work resources have been added yet."}</div>}
                </div>
              </>
            )}
          </>
        )}

        {section === "codes" && (
          <>
            <SectionHeader eyebrow={isArabic ? "إدارة التسجيل" : "ENROLLMENT MANAGEMENT"} title={isArabic ? "أكواد التسجيل" : "Access codes"} description={isPreview ? (isArabic ? "ولّد أكواد تسجيل مرتبطة بتدريب محدد." : "Generate enrollment codes for a specific training.") : (isArabic ? "تُحفظ بصمات الأكواد فقط. احفظ الكود فور توليده، فلن يظهر مجدداً." : "Only code hashes are stored. Save each code when generated; it cannot be shown again.")} />
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "توليد أكواد جديدة" : "Generate access codes"}<p>{isArabic ? "من 1 إلى 100 كود في المرة الواحدة." : "Create 1–100 codes at a time."}</p></h2></div></div>
              <div className="admin-panel-body"><form className="admin-form-grid" onSubmit={generateCodes}>
                <div className="field"><label htmlFor="code-course">{isArabic ? "التدريب" : "Training"}</label><select id="code-course" name="courseId" defaultValue="" required><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                <div className="field"><label htmlFor="code-count">{isArabic ? "عدد الأكواد" : "Quantity"}</label><input id="code-count" name="count" type="number" min="1" max="100" required placeholder="1–100" /></div>
                <div className="field-full"><button className="button button-small" type="submit"><Icon name="spark" size={15} />{isArabic ? "توليد الأكواد" : "Generate codes"}</button></div>
              </form></div>
            </div>
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "سجل الأكواد" : "Generated codes"}<p>{codes.length} {isArabic ? "كود" : "codes"}</p></h2></div>{isPreview && <button className="admin-row-actions" type="button" onClick={() => { setCodes([]); setMessage(isArabic ? "تم حذف جميع الأكواد." : "All codes deleted."); }}>{isArabic ? "حذف الكل" : "Delete all"}</button>}</div>
              {codes.length ? <div className="code-grid">{codes.map((code) => <div className="code-item" key={code.id}><span><code>{code.value || (isArabic ? "الكود مخفي بعد التوليد" : "Code hidden after generation")}</code><small style={{ display: "block", marginTop: ".3rem" }}>{onlineList.find((course) => course.id === code.courseId)?.title ?? "Training removed"} · {code.learner}</small></span><span className={`status-pill${code.status === "Used" ? " pending" : ""}`}>{isArabic ? (code.status === "Used" ? "مستخدم" : "متاح") : code.status}</span>{(isPreview || code.status === "Available") && <button aria-label={isArabic ? "حذف الكود" : `Delete code ${code.value || code.id}`} className="inline-actions" onClick={() => { void deleteCode(code); }}><Icon name="close" size={15} /></button>}</div>)}</div> : <div className="admin-empty">{isArabic ? "لا توجد أكواد حالياً. اختر تدريباً وعدداً لتوليد أكواد." : "No codes yet. Choose a training and quantity to generate codes."}</div>}
            </div>
          </>
        )}

        {section === "users" && (
          <>
            <SectionHeader eyebrow={isArabic ? "مجتمع المتعلمين" : "LEARNER DIRECTORY"} title={isArabic ? "المتعلمون" : "Learner accounts"} description={isArabic ? "ملفات المتعلمين وتقدمهم." : "Learner profiles and progress."} />
            <div className="admin-panel"><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{isArabic ? "المتعلم" : "Learner"}</th><th>{isArabic ? "رقم المستخدم" : "User ID"}</th><th>{isArabic ? "التدريبات" : "Training"}</th><th>{isArabic ? "التقدم" : "Progress"}</th><th>{isArabic ? "إجراء" : "Action"}</th></tr></thead><tbody>
              {learners.map((learner) => <tr key={learner.id}><td><strong>{learner.name}</strong><br /><span className="field-hint">{learner.email}</span></td><td>{learner.id}</td><td>{learner.courses}</td><td><div style={{ display: "flex", alignItems: "center", gap: ".5rem" }}><div className="progress-track" style={{ width: "75px" }}><div className="progress-fill" style={{ width: `${learner.progress}%` }} /></div>{learner.progress}%</div></td><td><div className="inline-actions"><button aria-label={`Delete ${learner.name}`} onClick={() => deleteLearner(learner.id)}><Icon name="close" size={16} /></button></div></td></tr>)}
            </tbody></table></div></div>
          </>
        )}

        {section === "administration" && (
          <>
            <SectionHeader eyebrow={isArabic ? "إدارة الصلاحيات" : "ACCESS MANAGEMENT"} title={isArabic ? "الإدارة والصلاحيات" : "Roles & administration"} description={isArabic ? "في النسخة الحقيقية تُدار الأدوار على الخادم ولا يمكن منح الصلاحيات من المتصفح." : "Live roles must be verified server-side; a browser cannot grant its own permissions."} />
            <div className="setup-notice" role="status"><Icon name="lock" size={18} /><span>{isArabic ? "إعداد مستخدمي الإدارة وكلمات المرور يتطلب Supabase Auth وعمليات خادمية آمنة." : "Admin accounts and password changes require Supabase Auth and secure server-side operations."}</span></div>
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "مستخدمو الإدارة" : "Admin accounts"}<p>{isArabic ? "قائمة توضيحية فقط، لا تنشئ صلاحيات فعلية." : "Illustrative list only. No real roles are being created."}</p></h2><button className="button button-small" disabled><Icon name="plus" size={14} />{isArabic ? "إضافة مستخدم" : "Add admin"}</button></div></div>
              <div className="admin-list">
                <div className="admin-list-row"><span><strong>Velix Owner</strong><small>owner@example.test</small></span><span className="role-chip">{isArabic ? "مدير رئيسي" : "Owner"}</span><span className="status-pill">{isArabic ? "نشط" : "Active"}</span><span className="admin-row-actions"><button type="button" disabled>{isArabic ? "إدارة آمنة غير مهيأة" : "Setup required"}</button></span></div>
                <div className="admin-list-row"><span><strong>Learning Editor</strong><small>editor@example.test</small></span><span className="role-chip">{isArabic ? "مدير محتوى" : "Content editor"}</span><span className="status-pill pending">{isArabic ? "مثال" : "Sample"}</span><span className="admin-row-actions"><button type="button" disabled>{isArabic ? "تعديل" : "Edit"}</button><button type="button" disabled>{isArabic ? "حذف" : "Delete"}</button></span></div>
              </div>
            </div>
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "صلاحيات الأدوار" : "Role permissions"}<p>{isArabic ? "صلاحيات مقترحة لتكوينها في قاعدة البيانات." : "Suggested permissions to configure in the database."}</p></h2></div></div>
              <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{isArabic ? "الصلاحية" : "Capability"}</th><th>{isArabic ? "المالك" : "Owner"}</th><th>{isArabic ? "مدير المحتوى" : "Content editor"}</th><th>{isArabic ? "المتعلم" : "Learner"}</th></tr></thead><tbody>
                <tr><td>{isArabic ? "إدارة الحسابات والصلاحيات" : "Manage accounts and roles"}</td><td>✓</td><td>—</td><td>—</td></tr>
                <tr><td>{isArabic ? "إدارة الدورات والدروس والملفات" : "Manage courses, lessons, and files"}</td><td>✓</td><td>✓</td><td>—</td></tr>
                <tr><td>{isArabic ? "إنشاء أكواد التسجيل" : "Generate enrollment codes"}</td><td>✓</td><td>✓</td><td>—</td></tr>
                <tr><td>{isArabic ? "عرض بيانات التقدم" : "View learner progress"}</td><td>✓</td><td>✓</td><td>{isArabic ? "ذاتي" : "Own only"}</td></tr>
              </tbody></table></div>
            </div>
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "حساب المدير الرئيسي" : "Primary admin profile"}<p>{isArabic ? "إعادة تعيين كلمة المرور والاسم تحتاج تدفق مصادقة فعلي." : "Changing the owner name or password requires an active authentication provider."}</p></h2></div></div><div className="admin-panel-body"><div className="admin-form-grid"><div className="field"><label htmlFor="ownerName">{isArabic ? "اسم المستخدم" : "Username"}</label><input id="ownerName" defaultValue="velix_owner" disabled /></div><div className="field"><label htmlFor="ownerPassword">{isArabic ? "كلمة المرور" : "Password"}</label><input id="ownerPassword" type="password" value="preview-disabled" disabled readOnly /></div><div className="field-full"><button className="button button-small" disabled>{isArabic ? "إعداد خدمة المصادقة مطلوب" : "Authentication setup required"}</button></div></div></div></div>
          </>
        )}
      </section>
      {message && <div className="toast" role="status">{message}</div>}
    </main>
  );
}

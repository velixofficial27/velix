"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Icon, startLiveSession, useVelix } from "@/components/site-chrome";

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
type VideoRecord = { id: string; courseId: string; title: string; order: number; durationSeconds: string | null; objectKey: string };
type ResourceRecord = { id: string; courseId: string; title: string; afterVideo: number; objectKey: string; fileName: string; contentType: string };
type AccessCode = { id: string; courseId: string; value: string; status: "Available" | "Used"; redeemedBy: string | null };
type Learner = { id: string; userId: string; username: string; name: string; email: string; role: string; courses: number; progress: number };
type AdminAccount = { id: string; userId: string; username: string; name: string; email: string; role: string };
type AdminInvite = { id: string; email: string; role: string };
type AdminProfile = { name: string; userId: string; role: string; username: string; email: string };

const adminRoles = ["owner", "admin", "editor"];
const navItems: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "grid" },
  { id: "interactive", label: "Interactive training", icon: "users" },
  { id: "online", label: "Online training", icon: "book" },
  { id: "codes", label: "Access codes", icon: "lock" },
  { id: "users", label: "Users", icon: "user" },
  { id: "administration", label: "Administration", icon: "settings" },
];
const navLabelsAr: Record<Section, string> = {
  overview: "نظرة عامة",
  interactive: "التدريب التفاعلي",
  online: "التدريب الأونلاين",
  codes: "أكواد التسجيل",
  users: "المستخدمون",
  administration: "الإدارة والصلاحيات",
};
const SERVICE_ROLE_SQL = [
  "grant usage on schema public to service_role;",
  "grant all on all tables in schema public to service_role;",
  "grant all on all sequences in schema public to service_role;",
  "grant execute on all functions in schema public to service_role;",
].join("\n");

function roleLabel(role: string, isArabic: boolean) {
  const labels = isArabic
    ? { owner: "المالك", admin: "مدير", editor: "محرر محتوى", learner: "متعلم" }
    : { owner: "Owner", admin: "Admin", editor: "Content editor", learner: "Learner" };
  return (labels as Record<string, string>)[role] ?? role;
}

function readError(value: unknown) {
  if (typeof value === "object" && value !== null && "error" in value && typeof value.error === "string") return value.error;
  return "";
}

function readArray(body: unknown, key: string): unknown[] {
  if (typeof body !== "object" || body === null || !(key in body)) return [];
  const value = (body as Record<string, unknown>)[key];
  return Array.isArray(value) ? value : [];
}

function SectionHeader({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) {
  return (
    <div className="admin-main-header">
      <div><p className="course-tag">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
      {children && <div className="admin-main-actions">{children}</div>}
    </div>
  );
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

function readDuration(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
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
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    category: record.category,
    description: record.description,
    duration: readDuration(record.duration_minutes),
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
    value: typeof record.code_value === "string" ? record.code_value : "",
    status: record.redeemed_at ? "Used" : "Available",
    redeemedBy: typeof record.redeemed_by === "string" ? record.redeemed_by : null,
  };
}

function mapApiVideo(value: unknown): VideoRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.training_id !== "string" || typeof record.title !== "string" || typeof record.display_order !== "number") return null;
  return {
    id: record.id,
    courseId: record.training_id,
    title: record.title,
    order: record.display_order,
    durationSeconds: typeof record.duration_seconds === "string" || typeof record.duration_seconds === "number" ? readDuration(record.duration_seconds) || null : null,
    objectKey: typeof record.object_key === "string" ? record.object_key : "",
  };
}

function mapApiResource(value: unknown): ResourceRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.training_id !== "string" || typeof record.title !== "string" || typeof record.after_video_order !== "number") return null;
  return {
    id: record.id,
    courseId: record.training_id,
    title: record.title,
    afterVideo: record.after_video_order,
    objectKey: typeof record.object_key === "string" ? record.object_key : "",
    fileName: typeof record.file_name === "string" ? record.file_name : "",
    contentType: typeof record.content_type === "string" ? record.content_type : "",
  };
}

function mapApiLearner(value: unknown): Learner | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.role !== "string") return null;
  return {
    id: record.id,
    userId: typeof record.userId === "string" ? record.userId : "",
    username: typeof record.username === "string" ? record.username : "",
    name: typeof record.name === "string" ? record.name : "",
    email: typeof record.email === "string" ? record.email : "",
    role: record.role,
    courses: typeof record.courses === "number" ? record.courses : 0,
    progress: typeof record.progress === "number" ? record.progress : 0,
  };
}

function mapAdminAccount(value: unknown): AdminAccount | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.role !== "string") return null;
  return {
    id: record.id,
    userId: typeof record.userId === "string" ? record.userId : "",
    username: typeof record.username === "string" ? record.username : "",
    name: typeof record.name === "string" ? record.name : "",
    email: typeof record.email === "string" ? record.email : "",
    role: record.role,
  };
}

function mapAdminInvite(value: unknown): AdminInvite | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.email !== "string" || typeof record.role !== "string") return null;
  return { id: record.id, email: record.email, role: record.role };
}

function parseSessionUser(value: unknown): AdminProfile | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.name !== "string" || typeof record.userId !== "string" || typeof record.role !== "string") return null;
  return {
    name: record.name,
    userId: record.userId,
    role: record.role,
    username: typeof record.username === "string" ? record.username : "",
    email: typeof record.email === "string" ? record.email : "",
  };
}

export default function AdminPage() {
  const { isArabic } = useVelix();
  const [authChecked, setAuthChecked] = useState(false);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [section, setSection] = useState<Section>("overview");
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [resources, setResources] = useState<ResourceRecord[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [canAssignRoles, setCanAssignRoles] = useState(false);
  const [currentProfileId, setCurrentProfileId] = useState("");
  const [loadedFor, setLoadedFor] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [onlineTab, setOnlineTab] = useState<"courses" | "videos" | "resources">("courses");
  const [editingCourse, setEditingCourse] = useState<string | null>(null);
  const [editingVideo, setEditingVideo] = useState<string | null>(null);
  const [editingResource, setEditingResource] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/me")
      .then(async (response) => {
        const result: unknown = await response.json().catch(() => null);
        if (!active) return;
        const user = typeof result === "object" && result !== null && "user" in result ? parseSessionUser(result.user) : null;
        if (user && adminRoles.includes(user.role)) {
          setAdmin(user);
        } else if (user) {
          setMessage(isArabic ? "هذا الحساب لا يملك صلاحية دخول مساحة الإدارة." : "This account does not have permission to open the admin workspace.");
        }
      })
      .catch(() => undefined)
      .finally(() => { if (active) setAuthChecked(true); });
    return () => { active = false; };
  }, [isArabic]);

  useEffect(() => {
    if (!admin) return;
    const loadKey = `${admin.userId}:${reloadToken}`;
    let active = true;
    async function loadWorkspace() {
      const endpoints = ["/api/trainings", "/api/admin/codes", "/api/admin/videos", "/api/admin/resources", "/api/admin/users", "/api/admin/admins"];
      try {
        const responses = await Promise.all(endpoints.map((url) => fetch(url)));
        const bodies: unknown[] = await Promise.all(responses.map((response) => response.json().catch(() => null)));
        if (!active) return;
        let firstError = "";
        const fail = (index: number, fallback: string) => { if (!firstError) firstError = readError(bodies[index]) || fallback; };
        if (responses[0].ok) setCourses(readArray(bodies[0], "trainings").map(mapApiCourse).filter((course): course is CourseRecord => course !== null));
        else fail(0, "We couldn't load the training catalog.");
        if (responses[1].ok) setCodes(readArray(bodies[1], "codes").map(mapApiCode).filter((code): code is AccessCode => code !== null));
        else fail(1, "We couldn't load registration codes.");
        if (responses[2].ok) setVideos(readArray(bodies[2], "videos").map(mapApiVideo).filter((video): video is VideoRecord => video !== null));
        else fail(2, "We couldn't load training videos.");
        if (responses[3].ok) setResources(readArray(bodies[3], "resources").map(mapApiResource).filter((resource): resource is ResourceRecord => resource !== null));
        else fail(3, "We couldn't load work resources.");
        if (responses[4].ok) setLearners(readArray(bodies[4], "users").map(mapApiLearner).filter((learner): learner is Learner => learner !== null));
        else fail(4, "We couldn't load registered accounts.");
        if (responses[5].ok) {
          setAdmins(readArray(bodies[5], "admins").map(mapAdminAccount).filter((account): account is AdminAccount => account !== null));
          setInvites(readArray(bodies[5], "invites").map(mapAdminInvite).filter((invite): invite is AdminInvite => invite !== null));
          const adminBody = bodies[5];
          if (typeof adminBody === "object" && adminBody !== null) {
            const record = adminBody as Record<string, unknown>;
            setCanAssignRoles(record.canAssignRoles === true);
            setCurrentProfileId(typeof record.currentProfileId === "string" ? record.currentProfileId : "");
          }
        } else fail(5, "We couldn't load administrator accounts.");
        if (firstError) setMessage(firstError);
      } catch {
        if (active) setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة. تحقق من اتصالك." : "We couldn't reach the admin service. Check your connection.");
      } finally {
        if (active) setLoadedFor(loadKey);
      }
    }
    void loadWorkspace();
    return () => { active = false; };
  }, [admin, reloadToken, isArabic]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4200);
    return () => window.clearTimeout(timer);
  }, [message]);

  const activeCourses = useMemo(() => courses.filter((course) => course.kind === (section === "interactive" ? "interactive" : "online")), [courses, section]);
  const onlineList = useMemo(() => courses.filter((course) => course.kind === "online"), [courses]);
  const editingCourseRecord = courses.find((item) => item.id === editingCourse);
  const editingVideoRecord = videos.find((item) => item.id === editingVideo);
  const editingResourceRecord = resources.find((item) => item.id === editingResource);
  const activeTitle = navItems.find((item) => item.id === section)?.label ?? "Overview";
  const isOwner = admin?.role === "owner";
  const dataLoading = Boolean(admin) && loadedFor !== `${admin?.userId ?? ""}:${reloadToken}`;

  function learnerLabel(redeemedBy: string | null) {
    if (!redeemedBy) return "—";
    return learners.find((learner) => learner.id === redeemedBy)?.name ?? redeemedBy;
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
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof result !== "object" || result === null || !("user" in result)) {
        setMessage(readError(result) || (isArabic ? "تعذر تسجيل الدخول إلى الإدارة." : "We couldn't sign in to the admin workspace."));
        return;
      }
      const user = parseSessionUser(result.user);
      if (!user) {
        setMessage(isArabic ? "تعذر التحقق من صلاحيات الحساب." : "We couldn't verify the account's permissions.");
        return;
      }
      if (!adminRoles.includes(user.role)) {
        setMessage(isArabic ? "هذا الحساب لا يملك صلاحية دخول مساحة الإدارة." : "This account does not have permission to open the admin workspace.");
        return;
      }
      startLiveSession({ name: user.name, userId: user.userId });
      setAdmin(user);
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة. تحقق من اتصالك." : "We couldn't reach the admin sign-in service. Check your connection.");
    } finally {
      setIsSubmittingLogin(false);
    }
  }

  async function signOutAdmin() {
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      if (!response.ok) {
        setMessage(isArabic ? "تعذر إنهاء الجلسة. حاول مرة أخرى." : "We couldn't end your session. Try again.");
        return;
      }
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة. تحقق من اتصالك." : "We couldn't reach the admin service. Check your connection.");
      return;
    }
    sessionStorage.removeItem("velix-session-user");
    window.dispatchEvent(new Event("velix-auth-changed"));
    setAdmin(null);
    setSection("overview");
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    const kind = section === "interactive" ? "interactive" : "online";
    const title = String(form.get("title") ?? "").trim();
    const category = String(form.get("category") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const durationText = String(form.get("duration") ?? "").trim();
    const registrationUrl = kind === "interactive" ? String(form.get("formUrl") ?? "").trim() : "";
    const contactPhone = kind === "online" ? String(form.get("phone") ?? "").trim() : "";
    const slug = editingCourseRecord?.slug ?? (slugify(title) || `${kind}-${crypto.randomUUID().slice(0, 8)}`);
    if (!title || !category || !description) {
      setMessage(isArabic ? "أكمل الحقول المطلوبة قبل الحفظ." : "Complete the required fields before saving.");
      return;
    }
    if (durationText.length > 120) {
      setMessage(isArabic ? "اجعل المدة أقل من 120 حرفاً." : "Keep the duration under 120 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(editingCourse ? `/api/trainings/${editingCourse}` : "/api/trainings", {
        method: editingCourse ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          slug,
          title,
          category,
          description,
          durationMinutes: durationText || null,
          registrationUrl,
          contactPhone,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't save the training.");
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
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة التدريبات." : "We couldn't reach the training service.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCourse(id: string) {
    if (!window.confirm(isArabic ? "سيتم حذف التدريب وكل الدروس والمرفقات والأكواد المرتبطة به. هل تريد المتابعة؟" : "This will delete the training and all linked lessons, resources, and codes. Continue?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/trainings/${id}`, { method: "DELETE" });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't delete the training.");
        return;
      }
      setCourses((items) => items.filter((item) => item.id !== id));
      setVideos((items) => items.filter((item) => item.courseId !== id));
      setResources((items) => items.filter((item) => item.courseId !== id));
      setCodes((items) => items.filter((item) => item.courseId !== id));
      if (editingCourse === id) setEditingCourse(null);
      setMessage(isArabic ? "تم حذف التدريب." : "Training deleted.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة التدريبات." : "We couldn't reach the training service.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadTrainingFile(file: File, trainingId: string, kind: "video" | "resource") {
    const contentType = file.type || "application/octet-stream";
    const response = await fetch("/api/storage/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trainingId, kind, contentType, size: file.size }),
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(readError(result) || "We couldn't prepare the file upload.");
    }
    const record = typeof result === "object" && result !== null ? result as Record<string, unknown> : {};
    if (typeof record.uploadUrl !== "string" || typeof record.objectKey !== "string") {
      throw new Error("The upload response was not valid.");
    }
    const upload = await fetch(record.uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: file });
    if (!upload.ok) {
      throw new Error(isArabic ? "تعذر رفع الملف إلى التخزين. تحقق من إعدادات التخزين وحاول مرة أخرى." : "We couldn't upload the file to storage. Check the storage settings and try again.");
    }
    return { objectKey: record.objectKey, fileName: file.name, contentType };
  }

  async function saveVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const trainingId = editingVideo ? (editingVideoRecord?.courseId ?? "") : String(form.get("courseId") ?? "");
    const title = String(form.get("title") ?? "").trim();
    const order = Number(form.get("order") ?? 0);
    const durationText = String(form.get("duration") ?? "").trim();
    const fileEntry = form.get("videoFile");
    const selectedFile = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;
    if (!trainingId || title.length < 2 || !Number.isInteger(order) || order < 1) {
      setMessage(isArabic ? "اختر تدريباً، واكتب الاسم والترتيب بشكل صحيح." : "Choose a training and enter a title and valid display order.");
      return;
    }
    if (durationText.length > 120) {
      setMessage(isArabic ? "اجعل مدة الفيديو أقل من 120 حرفاً." : "Keep the video duration under 120 characters.");
      return;
    }
    if (!editingVideo && !selectedFile) {
      setMessage(isArabic ? "اختر ملف الفيديو للرفع." : "Choose a video file to upload.");
      return;
    }
    setBusy(true);
    try {
      let objectKey = editingVideoRecord?.objectKey ?? "";
      if (selectedFile) {
        const uploaded = await uploadTrainingFile(selectedFile, trainingId, "video");
        objectKey = uploaded.objectKey;
      }
      const response = await fetch(editingVideo ? `/api/admin/videos/${editingVideo}` : "/api/admin/videos", {
        method: editingVideo ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trainingId, title, displayOrder: order, durationSeconds: durationText || null, objectKey }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't save the video.");
        return;
      }
      const saved = typeof result === "object" && result !== null && "video" in result ? mapApiVideo((result as Record<string, unknown>).video) : null;
      if (!saved) {
        setMessage("The saved video response was not valid.");
        return;
      }
      setVideos((items) => editingVideo ? items.map((item) => item.id === editingVideo ? saved : item) : [...items, saved].sort((a, b) => a.order - b.order));
      setMessage(isArabic ? "تم حفظ الفيديو." : "Video saved.");
      setEditingVideo(null);
      formElement.reset();
      setReloadToken((value) => value + 1);
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : (isArabic ? "تعذر حفظ الفيديو." : "We couldn't save the video."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteVideo(video: VideoRecord) {
    if (!window.confirm(isArabic ? "سيتم حذف الفيديو وملفه من التخزين. هل تريد المتابعة؟" : "This will delete the video record and its stored file. Continue?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/videos/${video.id}`, { method: "DELETE" });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't delete the video.");
        return;
      }
      setVideos((items) => items.filter((item) => item.id !== video.id));
      if (editingVideo === video.id) setEditingVideo(null);
      setMessage(isArabic ? "تم حذف الفيديو." : "Video deleted.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الفيديوهات." : "We couldn't reach the video service.");
    } finally {
      setBusy(false);
    }
  }

  async function saveResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const trainingId = editingResource ? (editingResourceRecord?.courseId ?? "") : String(form.get("courseId") ?? "");
    const title = String(form.get("title") ?? "").trim();
    const afterVideo = Number(form.get("afterVideo") ?? 0);
    const fileEntry = form.get("resourceFile");
    const selectedFile = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;
    if (!trainingId || title.length < 2 || !Number.isInteger(afterVideo) || afterVideo < 1) {
      setMessage(isArabic ? "اختر تدريباً وفيديوً صحيحاً واكتب اسم المرفق." : "Choose a training and a valid lesson, and enter a resource name.");
      return;
    }
    if (!editingResource && !selectedFile) {
      setMessage(isArabic ? "اختر ملف المرفق للرفع." : "Choose a resource file to upload.");
      return;
    }
    setBusy(true);
    try {
      let objectKey = editingResourceRecord?.objectKey ?? "";
      let fileName = editingResourceRecord?.fileName ?? "";
      let contentType = editingResourceRecord?.contentType ?? "";
      if (selectedFile) {
        const uploaded = await uploadTrainingFile(selectedFile, trainingId, "resource");
        objectKey = uploaded.objectKey;
        fileName = uploaded.fileName;
        contentType = uploaded.contentType;
      }
      const response = await fetch(editingResource ? `/api/admin/resources/${editingResource}` : "/api/admin/resources", {
        method: editingResource ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trainingId, title, afterVideo, objectKey, fileName, contentType }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't save the resource.");
        return;
      }
      const saved = typeof result === "object" && result !== null && "resource" in result ? mapApiResource((result as Record<string, unknown>).resource) : null;
      if (!saved) {
        setMessage("The saved resource response was not valid.");
        return;
      }
      setResources((items) => editingResource ? items.map((item) => item.id === editingResource ? saved : item) : [saved, ...items].sort((a, b) => a.afterVideo - b.afterVideo));
      setMessage(isArabic ? "تم حفظ المرفق." : "Resource saved.");
      setEditingResource(null);
      formElement.reset();
      setReloadToken((value) => value + 1);
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : (isArabic ? "تعذر حفظ المرفق." : "We couldn't save the resource."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteResource(resource: ResourceRecord) {
    if (!window.confirm(isArabic ? "سيتم حذف المرفق وملفه من التخزين. هل تريد المتابعة؟" : "This will delete the resource record and its stored file. Continue?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/resources/${resource.id}`, { method: "DELETE" });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't delete the resource.");
        return;
      }
      setResources((items) => items.filter((item) => item.id !== resource.id));
      if (editingResource === resource.id) setEditingResource(null);
      setMessage(isArabic ? "تم حذف المرفق." : "Resource deleted.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة المرفقات." : "We couldn't reach the resource service.");
    } finally {
      setBusy(false);
    }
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
    setBusy(true);
    try {
      const response = await fetch("/api/admin/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trainingId: courseId, count: requested }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't generate registration codes.");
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
        generated.push({ id: code.id, courseId: code.trainingId, value: code.value, status: "Available", redeemedBy: null });
      }
      if (generated.length !== requested) {
        setMessage("The generated codes response did not match the requested quantity.");
        return;
      }
      setCodes((items) => [...generated, ...items]);
      setMessage(isArabic ? `تم توليد ${requested} أكواد. يمكنك نسخها من سجل الأكواد في أي وقت.` : `${requested} codes generated. You can copy them from the list at any time.`);
      formElement.reset();
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الأكواد." : "We couldn't reach the registration codes service.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCode(code: AccessCode) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/codes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: code.id }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't delete the registration code.");
        return;
      }
      setCodes((items) => items.filter((item) => item.id !== code.id));
      setMessage(isArabic ? "تم حذف الكود." : "Registration code deleted.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الأكواد." : "We couldn't reach the registration codes service.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode(code: AccessCode) {
    if (!code.value) return;
    const copied = await writeClipboard(code.value);
    if (!copied) {
      setMessage(isArabic ? "تعذر النسخ التلقائي. انسخ الكود يدوياً." : "Copy failed. Copy the code manually.");
      return;
    }
    setCopiedCodeId(code.id);
    window.setTimeout(() => setCopiedCodeId((current) => (current === code.id ? null : current)), 1800);
    setMessage(isArabic ? "تم نسخ الكود." : "Code copied.");
  }

  async function deleteLearner(learner: Learner) {
    if (!window.confirm(isArabic ? `سيتم حذف حساب ${learner.name} وتسجيلاته وتقدمه نهائياً. هل تريد المتابعة؟` : `This will permanently delete ${learner.name}'s account, enrollments, and progress. Continue?`)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/users?id=${encodeURIComponent(learner.id)}`, { method: "DELETE" });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't remove this account.");
        return;
      }
      setLearners((items) => items.filter((item) => item.id !== learner.id));
      setMessage(isArabic ? "تم حذف الحساب." : "Account removed.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة المستخدمين." : "We couldn't reach the user service.");
    } finally {
      setBusy(false);
    }
  }

  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const role = String(form.get("role") ?? "editor");
    if (!email) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't save the administrator role.");
        return;
      }
      const record = typeof result === "object" && result !== null ? result as Record<string, unknown> : {};
      formElement.reset();
      setMessage(record.invited === true
        ? (isArabic ? "تم حفظ الدعوة. ستُطبَّق الصلاحية تلقائياً عند تسجيل هذا البريد." : "Invitation saved. The role will apply automatically when this email signs up.")
        : (isArabic ? "تم تحديث دور الحساب." : "Account role updated."));
      setReloadToken((value) => value + 1);
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة." : "We couldn't reach the administration service.");
    } finally {
      setBusy(false);
    }
  }

  async function changeAdminRole(id: string, role: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, role }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't update this role.");
        return;
      }
      setAdmins((items) => items.map((item) => item.id === id ? { ...item, role } : item));
      setMessage(isArabic ? "تم تحديث الدور." : "Role updated.");
      setReloadToken((value) => value + 1);
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة." : "We couldn't reach the administration service.");
    } finally {
      setBusy(false);
    }
  }

  async function adminDelete(payload: { kind: "admin" | "invite"; id: string }, success: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/admins", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't complete this action.");
        return;
      }
      if (payload.kind === "invite") setInvites((items) => items.filter((item) => item.id !== payload.id));
      else setAdmins((items) => items.filter((item) => item.id !== payload.id));
      setMessage(success);
      setReloadToken((value) => value + 1);
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الإدارة." : "We couldn't reach the administration service.");
    } finally {
      setBusy(false);
    }
  }

  async function removeAdmin(account: AdminAccount) {
    if (!window.confirm(isArabic ? `سيتم إلغاء صلاحيات الإدارة عن ${account.name} وتحويله إلى متعلم. هل تريد المتابعة؟` : `This will revoke administrator access for ${account.name} and move them to the learner role. Continue?`)) return;
    await adminDelete({ kind: "admin", id: account.id }, isArabic ? "تمت إزالة صلاحية الإدارة." : "Administrator access revoked.");
  }

  async function cancelInvite(invite: AdminInvite) {
    await adminDelete({ kind: "invite", id: invite.id }, isArabic ? "تم إلغاء الدعوة." : "Invitation cancelled.");
  }

  async function writeClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to the legacy copy command when clipboard access is unavailable.
      }
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  }

  async function copySql() {
    const copied = await writeClipboard(SERVICE_ROLE_SQL);
    if (copied) {
      setMessage(isArabic ? "تم نسخ أوامر SQL." : "SQL copied.");
    } else {
      setMessage(isArabic ? "تعذر النسخ التلقائي. انسخ الأوامر يدوياً." : "Copy failed. Copy the statements manually.");
    }
  }

  async function saveOwnerName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin) return;
    const formElement = event.currentTarget;
    const name = String(new FormData(formElement).get("name") ?? "").trim();
    if (name.length < 2 || name.length > 80) {
      setMessage(isArabic ? "اسم العرض يجب أن يكون بين حرفين و80 حرفاً." : "Display name must be between 2 and 80 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't update your profile.");
        return;
      }
      setAdmin((current) => current ? { ...current, name } : current);
      startLiveSession({ name, userId: admin.userId });
      setMessage(isArabic ? "تم تحديث الاسم." : "Name updated.");
      setReloadToken((value) => value + 1);
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الحساب." : "We couldn't reach the account service.");
    } finally {
      setBusy(false);
    }
  }

  async function saveOwnerPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    if (password.length < 8 || password.length > 128) {
      setMessage(isArabic ? "كلمة المرور يجب أن تكون بين 8 و128 حرفاً." : "Password must be between 8 and 128 characters.");
      return;
    }
    if (password !== confirm) {
      setMessage(isArabic ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(readError(result) || "We couldn't update your password.");
        return;
      }
      formElement.reset();
      setMessage(isArabic ? "تم تحديث كلمة المرور." : "Password updated.");
    } catch {
      setMessage(isArabic ? "تعذر الاتصال بخدمة الحساب." : "We couldn't reach the account service.");
    } finally {
      setBusy(false);
    }
  }

  if (!authChecked) {
    return (
      <main className="admin-login-wrap">
        <section className="admin-login">
          <p className="field-hint">{isArabic ? "جارٍ التحقق من الجلسة..." : "Checking your session…"}</p>
        </section>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="admin-login-wrap">
        <section className="admin-login">
          <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "دخول آمن للإدارة" : "SECURE ADMIN ACCESS"}</p>
          <h1>{isArabic ? "مرحباً بعودتك إلى الإدارة." : "Admin sign in"}</h1>
          <p>{isArabic ? "سجّل الدخول بحساب يملك صلاحية إدارية للوصول إلى مساحة العمل." : "Sign in with an account that has administrator access to open the workspace."}</p>
          {!supabaseConfigured && <div className="setup-notice" style={{ marginTop: "1.1rem" }} role="status"><Icon name="lock" size={18} /><span>{isArabic ? "Supabase غير مضبوط. دخول الإدارة غير متاح." : "Supabase is not configured. Admin sign-in is unavailable."}</span></div>}
          <form onSubmit={signInAdmin}>
            <div className="field"><label htmlFor="admin-email">{isArabic ? "البريد الإلكتروني أو رقم المستخدم" : "Email or user ID"}</label><input id="admin-email" name="identity" autoComplete="username" required disabled={!supabaseConfigured} /></div>
            <div className="field"><label htmlFor="admin-password">{isArabic ? "كلمة المرور" : "Password"}</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required disabled={!supabaseConfigured} /></div>
            <label className="checkbox-row"><input type="checkbox" name="remember" /><span>{isArabic ? "تذكرني على هذا الجهاز" : "Remember me on this device"}</span></label>
            {message && <p className="field-error" role="status">{message}</p>}
            <button type="submit" className="button" style={{ width: "100%", marginTop: "1rem" }} disabled={!supabaseConfigured || isSubmittingLogin}>{isSubmittingLogin ? (isArabic ? "جارٍ التحقق..." : "Checking access…") : (isArabic ? "تسجيل الدخول" : "Sign in")}<Icon name="arrow" size={15} /></button>
          </form>
          <p className="auth-switch">{isArabic ? "ليس لديك صلاحية إدارية؟" : "Don't have administrator access?"} <Link href="/login">{isArabic ? "دخول المتعلمين" : "Learner sign in"}</Link></p>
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
              <Icon name={item.icon} size={18} />{isArabic ? navLabelsAr[item.id] : item.label}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom"><span className="admin-user-avatar">{admin.name.slice(0, 1).toUpperCase() || "V"}</span><span><strong>{admin.name}</strong><small>{roleLabel(admin.role, isArabic)}{admin.username ? ` · @${admin.username}` : ""}</small></span></div>
      </aside>
      <section className="admin-main">
        <div className="preview-notice" role="status"><Icon name="user" size={18} /><span><strong>{admin.name}</strong>{admin.username ? ` · @${admin.username}` : ""} · {roleLabel(admin.role, isArabic)}</span><button type="button" className="demo-button" style={{ marginInlineStart: "auto", marginBlockStart: 0 }} onClick={() => { void signOutAdmin(); }}>{isArabic ? "تسجيل الخروج" : "Sign out"}</button></div>
        {section === "overview" && (
          <>
            <SectionHeader eyebrow={isArabic ? "لوحة المتابعة" : "WORKSPACE OVERVIEW"} title={isArabic ? "نظرة عامة" : "A clear view of Velix"} description={isArabic ? "تابع محتوى التدريب والمستخدمين من مساحة واحدة." : "Training content and registered users, brought together."} />
            <div className="admin-metrics">
              <div className="metric-card"><span>{isArabic ? "التدريبات" : "Training programs"}</span><strong>{dataLoading ? "—" : courses.length}</strong><small>{isArabic ? "في الكتالوج" : "In catalog"}</small></div>
              <div className="metric-card"><span>{isArabic ? "المستخدمون" : "Users"}</span><strong>{dataLoading ? "—" : learners.length}</strong><small>{isArabic ? "حسابات مسجلة" : "Registered accounts"}</small></div>
              <div className="metric-card"><span>{isArabic ? "أكواد متاحة" : "Available codes"}</span><strong>{dataLoading ? "—" : codes.filter((code) => code.status === "Available").length}</strong><small>{isArabic ? "جاهزة للاستخدام" : "Ready to use"}</small></div>
              <div className="metric-card"><span>{isArabic ? "الدروس" : "Lesson records"}</span><strong>{dataLoading ? "—" : videos.length}</strong><small>{isArabic ? "فيديوهات مضافة" : "Uploaded videos"}</small></div>
            </div>
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "ماذا تريد أن تدير؟" : "Where would you like to start?"}<p>{isArabic ? "اختر قسماً لمتابعة المحتوى أو بيانات المستخدمين." : "Choose a workspace to manage training content or user records."}</p></h2></div></div>
              <div className="admin-list">
                {navItems.slice(1).map((item) => <button className="admin-list-row" key={item.id} style={{ width: "100%", border: 0, background: "transparent", textAlign: "start", cursor: "pointer" }} onClick={() => setSection(item.id)}><span className="resource-icon"><Icon name={item.icon} /></span><span><strong>{isArabic ? navLabelsAr[item.id] : item.label}</strong><small>{isArabic ? "إدارة الإعدادات والسجلات" : "Manage settings and records"}</small></span><span className="admin-row-actions"><Icon name="arrow" size={17} /></span></button>)}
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
                      <div className="field"><label htmlFor="course-title">{isArabic ? "اسم التدريب" : "Training name"}</label><input id="course-title" name="title" defaultValue={editingCourseRecord?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="course-category">{isArabic ? "الفئة" : "Category"}</label><input id="course-category" name="category" defaultValue={editingCourseRecord?.category ?? ""} required /></div>
                      <div className="field field-full"><label htmlFor="course-description">{isArabic ? "التفاصيل" : "Description"}</label><textarea id="course-description" name="description" defaultValue={editingCourseRecord?.description ?? ""} required /></div>
                      <div className="field"><label htmlFor="course-duration">{isArabic ? "المدة" : "Duration"}</label><input id="course-duration" name="duration" defaultValue={editingCourseRecord?.duration ?? ""} placeholder={isArabic ? "مثال: 3 ساعات أو 90 دقيقة" : "e.g. 3 hours or 90 minutes"} /></div>
                      {section === "interactive" ? (
                        <div className="field"><label htmlFor="form-url">{isArabic ? "رابط Google Form" : "Google Form URL"}</label><input id="form-url" name="formUrl" type="url" required defaultValue={editingCourseRecord?.formUrl ?? ""} placeholder="https://docs.google.com/forms/..." /></div>
                      ) : (
                        <div className="field"><label htmlFor="course-phone">{isArabic ? "رقم التواصل لكود التسجيل" : "Enrollment contact number"}</label><input id="course-phone" name="phone" defaultValue={editingCourseRecord?.phone ?? ""} placeholder="+20 ..." /></div>
                      )}
                      <div className="field-full" style={{ display: "flex", gap: ".55rem", marginTop: ".8rem" }}><button type="submit" className="button button-small" disabled={busy}><Icon name={editingCourse ? "check" : "plus"} size={15} />{editingCourse ? (isArabic ? "حفظ التعديل" : "Save changes") : (isArabic ? "إضافة التدريب" : "Add training")}</button>{editingCourse && <button type="button" className="button button-small button-outline" onClick={() => setEditingCourse(null)}>{isArabic ? "إلغاء التعديل" : "Cancel edit"}</button>}</div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{isArabic ? "سجل التدريبات" : "Training catalog"}<p>{dataLoading ? (isArabic ? "جارٍ التحميل..." : "Loading…") : `${activeCourses.length} ${isArabic ? "سجلات" : "records"}`}</p></h2></div></div>
                  {activeCourses.length ? <div className="admin-list">{activeCourses.map((course) => <div className="admin-list-row" key={course.id}><span><strong>{course.title}</strong><small>{course.category} · {course.duration || (isArabic ? "المدة غير محددة" : "Duration not set")}</small></span><span className="admin-row-meta">{course.kind === "interactive" ? (course.formUrl ? <span className="status-pill">{isArabic ? "الرابط جاهز" : "Link added"}</span> : <span className="status-pill pending">{isArabic ? "الرابط غير مضاف" : "Link pending"}</span>) : (course.phone || (isArabic ? "رقم التواصل غير مضاف" : "Contact not set"))}</span><span className="admin-row-actions"><button type="button" disabled={busy} onClick={() => setEditingCourse(course.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" disabled={busy} onClick={() => { void deleteCourse(course.id); }}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل التدريبات..." : "Loading training…") : (isArabic ? "لا توجد تدريبات في هذا القسم بعد." : "No training in this section yet.")}</div>}
                </div>
              </>
            )}
            {section === "online" && onlineTab === "videos" && (
              <>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{editingVideo ? (isArabic ? "تعديل بيانات الفيديو" : "Edit video details") : (isArabic ? "إضافة فيديو تدريبي" : "Add a training video")}<p>{isArabic ? "يُرفع ملف الفيديو مباشرة إلى التخزين السحابي." : "The video file uploads directly to cloud storage."}</p></h2></div></div>
                  <div className="admin-panel-body">
                    <form key={editingVideo ?? "new-video"} onSubmit={saveVideo} className="admin-form-grid">
                      <div className="field"><label htmlFor="video-course">{isArabic ? "التدريب" : "Training"}</label><select id="video-course" name="courseId" defaultValue={editingVideoRecord?.courseId ?? ""} required disabled={Boolean(editingVideo)}><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                      <div className="field"><label htmlFor="video-title">{isArabic ? "اسم الفيديو" : "Video title"}</label><input id="video-title" name="title" defaultValue={editingVideoRecord?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="video-file">{isArabic ? "ملف الفيديو" : "Video file"}</label><input id="video-file" name="videoFile" type="file" accept="video/*" required={!editingVideo} /><span className="field-hint">{editingVideo ? (isArabic ? "اتركه فارغاً للإبقاء على الملف الحالي، أو اختر ملفاً لاستبداله." : "Leave empty to keep the current file, or choose a file to replace it.") : (isArabic ? "مطلوب لرفع الفيديو." : "Required to upload the video.")}</span></div>
                      <div className="field"><label htmlFor="video-order">{isArabic ? "ترتيب العرض" : "Display order"}</label><input id="video-order" name="order" type="number" min="1" max="999" defaultValue={editingVideoRecord?.order ?? 1} required /></div>
                      <div className="field"><label htmlFor="video-duration">{isArabic ? "مدة الفيديو" : "Video duration"}</label><input id="video-duration" name="duration" defaultValue={editingVideoRecord?.durationSeconds ?? ""} placeholder={isArabic ? "مثال: 12:45 أو 45 دقيقة" : "e.g. 12:45 or 45 minutes"} /></div>
                      <div className="field-full" style={{ display: "flex", gap: ".55rem" }}><button type="submit" className="button button-small" disabled={busy}><Icon name={editingVideo ? "check" : "plus"} size={15} />{editingVideo ? (isArabic ? "حفظ الفيديو" : "Save video") : (isArabic ? "رفع وحفظ الفيديو" : "Upload and save video")}</button>{editingVideo && <button type="button" className="button button-small button-outline" onClick={() => setEditingVideo(null)}>{isArabic ? "إلغاء التعديل" : "Cancel edit"}</button>}</div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "سجل الفيديوهات" : "Video records"}<p>{videos.length} {isArabic ? "فيديوهات" : "videos"}</p></h2></div></div>
                  {videos.length ? <div className="admin-list">{videos.map((video) => <div className="admin-list-row" key={video.id}><span><strong>{video.order}. {video.title}</strong><small>{onlineList.find((item) => item.id === video.courseId)?.title ?? "Training removed"} · {video.objectKey.split("/").pop() || video.objectKey}</small></span><span className="admin-row-meta">{video.durationSeconds || "—"}</span><span className="admin-row-actions"><button type="button" disabled={busy} onClick={() => setEditingVideo(video.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" disabled={busy} onClick={() => { void deleteVideo(video); }}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل الفيديوهات..." : "Loading videos…") : (isArabic ? "أضف فيديو لبدء تنظيم دروس التدريب." : "Add a video to start organizing the training lessons.")}</div>}
                </div>
              </>
            )}
            {section === "online" && onlineTab === "resources" && (
              <>
                <div className="admin-panel">
                  <div className="admin-panel-header"><div><h2>{editingResource ? (isArabic ? "تعديل المرفق" : "Edit resource") : (isArabic ? "إضافة مرفق عمل" : "Add a work resource")}<p>{isArabic ? "يُرفع الملف مباشرة إلى التخزين السحابي." : "The file uploads directly to cloud storage."}</p></h2></div></div>
                  <div className="admin-panel-body">
                    <form key={editingResource ?? "new-resource"} onSubmit={saveResource} className="admin-form-grid">
                      <div className="field"><label htmlFor="resource-course">{isArabic ? "التدريب" : "Training"}</label><select id="resource-course" name="courseId" defaultValue={editingResourceRecord?.courseId ?? ""} required disabled={Boolean(editingResource)}><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                      <div className="field"><label htmlFor="resource-title">{isArabic ? "اسم المرفق" : "Resource name"}</label><input id="resource-title" name="title" defaultValue={editingResourceRecord?.title ?? ""} required /></div>
                      <div className="field"><label htmlFor="resource-order">{isArabic ? "إظهاره بعد فيديو رقم" : "Show after lesson"}</label><input id="resource-order" name="afterVideo" type="number" min="1" max="999" defaultValue={editingResourceRecord?.afterVideo ?? 1} required /></div>
                      <div className="field"><label htmlFor="resource-file">{isArabic ? "ملف المرفق" : "Resource file"}</label><input id="resource-file" name="resourceFile" type="file" required={!editingResource} /><span className="field-hint">{editingResource ? (isArabic ? "اتركه فارغاً للإبقاء على الملف الحالي، أو اختر ملفاً لاستبداله." : "Leave empty to keep the current file, or choose a file to replace it.") : (isArabic ? "مطلوب لرفع المرفق." : "Required to upload the resource.")}</span></div>
                      <div className="field-full" style={{ display: "flex", gap: ".55rem" }}><button type="submit" className="button button-small" disabled={busy}><Icon name={editingResource ? "check" : "plus"} size={15} />{editingResource ? (isArabic ? "حفظ التعديل" : "Save changes") : (isArabic ? "رفع وحفظ المرفق" : "Upload and save resource")}</button>{editingResource && <button type="button" className="button button-small button-outline" onClick={() => setEditingResource(null)}>{isArabic ? "إلغاء التعديل" : "Cancel edit"}</button>}</div>
                    </form>
                  </div>
                </div>
                <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "مرفقات العمل" : "Work resources"}<p>{resources.length} {isArabic ? "ملفات" : "files"}</p></h2></div></div>
                  {resources.length ? <div className="admin-list">{resources.map((resource) => <div className="admin-list-row" key={resource.id}><span><strong>{resource.title}</strong><small>{onlineList.find((item) => item.id === resource.courseId)?.title ?? "Training removed"} · {isArabic ? `بعد الفيديو ${resource.afterVideo}` : `After lesson ${resource.afterVideo}`}</small></span><span className="admin-row-meta">{resource.fileName || (isArabic ? "لا يوجد ملف مرفق" : "No file attached")}</span><span className="admin-row-actions"><button type="button" disabled={busy} onClick={() => setEditingResource(resource.id)}>{isArabic ? "تعديل" : "Edit"}</button><button type="button" disabled={busy} onClick={() => { void deleteResource(resource); }}>{isArabic ? "حذف" : "Delete"}</button></span></div>)}</div> : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل المرفقات..." : "Loading resources…") : (isArabic ? "لا توجد مرفقات مضافة بعد." : "No work resources have been added yet.")}</div>}
                </div>
              </>
            )}
          </>
        )}

        {section === "codes" && (
          <>
            <SectionHeader eyebrow={isArabic ? "إدارة التسجيل" : "ENROLLMENT MANAGEMENT"} title={isArabic ? "أكواد التسجيل" : "Access codes"} description={isArabic ? "أكواد قصيرة وسهلة يمكنك نسخها ومشاركتها، وتبقى ظاهرة في السجل بعد التوليد." : "Short, easy-to-share codes you can copy and revisit from the list at any time."} />
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "توليد أكواد جديدة" : "Generate access codes"}<p>{isArabic ? "من 1 إلى 100 كود في المرة الواحدة." : "Create 1–100 codes at a time."}</p></h2></div></div>
              <div className="admin-panel-body"><form className="admin-form-grid" onSubmit={generateCodes}>
                <div className="field"><label htmlFor="code-course">{isArabic ? "التدريب" : "Training"}</label><select id="code-course" name="courseId" defaultValue="" required><option value="" disabled>{isArabic ? "اختر تدريباً" : "Choose a training"}</option>{onlineList.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></div>
                <div className="field"><label htmlFor="code-count">{isArabic ? "عدد الأكواد" : "Quantity"}</label><input id="code-count" name="count" type="number" min="1" max="100" required placeholder="1–100" /></div>
                <div className="field-full"><button className="button button-small" type="submit" disabled={busy}><Icon name="spark" size={15} />{isArabic ? "توليد الأكواد" : "Generate codes"}</button></div>
              </form></div>
            </div>
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "سجل الأكواد" : "Generated codes"}<p>{codes.length} {isArabic ? "كود" : "codes"}</p></h2></div></div>
              {codes.length ? <div className="code-grid">{codes.map((code) => <div className="code-item" key={code.id}><span><code>{code.value || (isArabic ? "كود قديم غير محفوظ" : "Legacy code not stored")}</code><small style={{ display: "block", marginTop: ".3rem" }}>{onlineList.find((course) => course.id === code.courseId)?.title ?? "Training removed"} · {code.status === "Used" ? learnerLabel(code.redeemedBy) : (isArabic ? "غير مستخدم" : "Not redeemed")}</small></span><span className="code-item-actions"><span className={`status-pill${code.status === "Used" ? " pending" : ""}`}>{isArabic ? (code.status === "Used" ? "مستخدم" : "متاح") : code.status}</span>{code.value && <button type="button" aria-label={isArabic ? "نسخ الكود" : `Copy code ${code.value}`} title={isArabic ? "نسخ الكود" : "Copy code"} className="inline-actions" onClick={() => { void copyCode(code); }}>{copiedCodeId === code.id ? <Icon name="check" size={15} /> : <Icon name="copy" size={15} />}</button>}{code.status === "Available" && <button type="button" aria-label={isArabic ? "حذف الكود" : `Delete code ${code.id}`} className="inline-actions" disabled={busy} onClick={() => { void deleteCode(code); }}><Icon name="close" size={15} /></button>}</span></div>)}</div> : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل الأكواد..." : "Loading codes…") : (isArabic ? "لا توجد أكواد حالياً. اختر تدريباً وعدداً لتوليد أكواد." : "No codes yet. Choose a training and quantity to generate codes.")}</div>}
            </div>
          </>
        )}

        {section === "users" && (
          <>
            <SectionHeader eyebrow={isArabic ? "الحسابات المسجلة" : "REGISTERED ACCOUNTS"} title={isArabic ? "المستخدمون" : "Users"} description={isArabic ? "جميع الحسابات المسجلة وتقدمهم في التدريبات." : "All registered accounts and their training progress."} />
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "سجل المستخدمين" : "User directory"}<p>{dataLoading ? (isArabic ? "جارٍ تحميل الحسابات..." : "Loading accounts…") : `${learners.length} ${isArabic ? "حساب" : "accounts"}`}</p></h2></div></div>
              {learners.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{isArabic ? "المستخدم" : "User"}</th><th>{isArabic ? "رقم المستخدم" : "User ID"}</th><th>{isArabic ? "الدور" : "Role"}</th><th>{isArabic ? "التدريبات" : "Training"}</th><th>{isArabic ? "التقدم" : "Progress"}</th><th>{isArabic ? "إجراء" : "Action"}</th></tr></thead><tbody>
                {learners.map((learner) => {
                  const canRemove = learner.id !== currentProfileId && learner.role !== "owner" && (learner.role === "learner" || isOwner);
                  return <tr key={learner.id}><td><strong>{learner.name}</strong><br /><span className="field-hint">{learner.email}{learner.username ? ` · @${learner.username}` : ""}</span></td><td>{learner.userId || "—"}</td><td><span className="role-chip">{roleLabel(learner.role, isArabic)}</span></td><td>{learner.courses}</td><td><div style={{ display: "flex", alignItems: "center", gap: ".5rem" }}><div className="progress-track" style={{ width: "75px" }}><div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, learner.progress))}%` }} /></div>{learner.progress}%</div></td><td>{canRemove ? <div className="inline-actions"><button type="button" aria-label={isArabic ? `حذف ${learner.name}` : `Delete ${learner.name}`} disabled={busy} onClick={() => { void deleteLearner(learner); }}><Icon name="close" size={16} /></button></div> : <span className="field-hint">—</span>}</td></tr>;
                })}
              </tbody></table></div> : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل الحسابات..." : "Loading accounts…") : (isArabic ? "لا توجد حسابات مسجلة بعد." : "No registered accounts yet.")}</div>}
            </div>
          </>
        )}

        {section === "administration" && (
          <>
            <SectionHeader eyebrow={isArabic ? "إدارة الصلاحيات" : "ACCESS MANAGEMENT"} title={isArabic ? "الإدارة والصلاحيات" : "Roles & administration"} description={isArabic ? "إدارة حسابات الإدارة والأدوار والدعوات من الخادم." : "Manage administrator accounts, roles, and invitations from the server."} />
            {isOwner && !canAssignRoles && (
              <div className="setup-notice" role="status" style={{ alignItems: "flex-start", flexDirection: "column", gap: ".6rem" }}>
                <span style={{ display: "flex", alignItems: "center", gap: ".7rem" }}><Icon name="lock" size={18} /><span>{isArabic ? "لتغيير الأدوار وتطبيق دعوات الإدارة تلقائياً، شغّل هذا SQL مرة واحدة في Supabase SQL Editor ثم أعد تحميل الصفحة." : "To change roles and apply admin invitations automatically, run this SQL once in the Supabase SQL Editor, then reload this page."}</span></span>
                <pre dir="ltr" style={{ width: "100%", margin: 0, padding: ".75rem", borderRadius: ".75rem", background: "oklch(100% 0 0 / 0.7)", fontSize: ".72rem", lineHeight: 1.7, overflowX: "auto", whiteSpace: "pre-wrap", textAlign: "left" }}>{SERVICE_ROLE_SQL}</pre>
                <button type="button" className="button button-small button-outline" onClick={() => { void copySql(); }}>{isArabic ? "نسخ أوامر SQL" : "Copy SQL"}</button>
              </div>
            )}
            {!isOwner && (
              <div className="setup-notice" role="status"><Icon name="lock" size={18} /><span>{isArabic ? "إدارة الحسابات والأدوار متاحة للمالك فقط. يمكنك مراجعة الصلاحيات أدناه." : "Managing accounts and roles is available to the owner only. You can review permissions below."}</span></div>
            )}
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "حسابات الإدارة" : "Admin accounts"}<p>{isArabic ? "الحسابات التي تملك صلاحية دخول مساحة الإدارة." : "Accounts allowed to open the admin workspace."}</p></h2></div></div>
              <div className="admin-list">
                {admins.length ? admins.map((account) => {
                  const manageable = isOwner && canAssignRoles && account.id !== currentProfileId && account.role !== "owner";
                  return (
                    <div className="admin-list-row" key={account.id}>
                      <span><strong>{account.name}</strong><small>{account.email}{account.username ? ` · @${account.username}` : ""}{account.userId ? ` · ${account.userId}` : ""}</small></span>
                      <span className="role-chip" style={{ justifySelf: "start" }}>{roleLabel(account.role, isArabic)}</span>
                      <span className="status-pill">{isArabic ? "نشط" : "Active"}</span>
                      <span className="admin-row-actions">
                        {manageable ? (
                          <>
                            <select aria-label={isArabic ? `دور ${account.name}` : `Role for ${account.name}`} value={account.role} disabled={busy} onChange={(event) => { void changeAdminRole(account.id, event.target.value); }} style={{ minHeight: 36, padding: "0 .5rem", borderRadius: ".75rem", border: "1px solid var(--line)", background: "var(--surface)", fontSize: ".71rem" }}>
                              <option value="admin">{roleLabel("admin", isArabic)}</option>
                              <option value="editor">{roleLabel("editor", isArabic)}</option>
                            </select>
                            <button type="button" disabled={busy} onClick={() => { void removeAdmin(account); }}>{isArabic ? "إزالة الصلاحية" : "Revoke access"}</button>
                          </>
                        ) : <span className="field-hint">{account.id === currentProfileId ? (isArabic ? "حسابك الحالي" : "This is you") : account.role === "owner" ? roleLabel("owner", isArabic) : "—"}</span>}
                      </span>
                    </div>
                  );
                }) : <div className="admin-empty">{dataLoading ? (isArabic ? "جارٍ تحميل حسابات الإدارة..." : "Loading admin accounts…") : (isArabic ? "لا توجد حسابات إدارة." : "No admin accounts.")}</div>}
              </div>
            </div>
            {isOwner && (
              <div className="admin-panel">
                <div className="admin-panel-header"><div><h2>{isArabic ? "دعوات الإدارة المعلقة" : "Pending admin invitations"}<p>{isArabic ? "تُطبَّق الصلاحية تلقائياً عند إنشاء حساب بهذا البريد." : "The role is applied automatically when this email creates an account."}</p></h2></div></div>
                <div className="admin-list">
                  {invites.length ? invites.map((invite) => (
                    <div className="admin-list-row" key={invite.id}>
                      <span><strong>{invite.email}</strong><small>{isArabic ? "لم يُنشئ صاحب البريد حساباً بعد." : "No account has been created for this email yet."}</small></span>
                      <span className="role-chip" style={{ justifySelf: "start" }}>{roleLabel(invite.role, isArabic)}</span>
                      <span className="status-pill pending">{isArabic ? "بانتظار التسجيل" : "Awaiting signup"}</span>
                      <span className="admin-row-actions"><button type="button" disabled={busy} onClick={() => { void cancelInvite(invite); }}>{isArabic ? "إلغاء الدعوة" : "Cancel invite"}</button></span>
                    </div>
                  )) : <div className="admin-empty">{isArabic ? "لا توجد دعوات معلقة." : "No pending invitations."}</div>}
                </div>
              </div>
            )}
            {isOwner && (
              <div className="admin-panel">
                <div className="admin-panel-header"><div><h2>{isArabic ? "إضافة حساب إدارة" : "Add an administrator"}<p>{isArabic ? "للحساب الموجود يُحدَّث الدور فوراً، وللبريد الجديد تُحفظ دعوة تُطبَّق عند التسجيل." : "Existing accounts get the role immediately; new emails get an invitation applied on signup."}</p></h2></div></div>
                <div className="admin-panel-body">
                  <form className="admin-form-grid" onSubmit={addAdmin}>
                    <div className="field"><label htmlFor="admin-invite-email">{isArabic ? "البريد الإلكتروني" : "Email address"}</label><input id="admin-invite-email" name="email" type="email" required placeholder="name@example.com" /></div>
                    <div className="field"><label htmlFor="admin-invite-role">{isArabic ? "الدور" : "Role"}</label><select id="admin-invite-role" name="role" defaultValue="editor"><option value="editor">{roleLabel("editor", isArabic)}</option><option value="admin">{roleLabel("admin", isArabic)}</option></select></div>
                    <div className="field-full"><button type="submit" className="button button-small" disabled={busy}><Icon name="plus" size={14} />{isArabic ? "حفظ الصلاحية" : "Save role"}</button></div>
                  </form>
                </div>
              </div>
            )}
            <div className="admin-panel"><div className="admin-panel-header"><div><h2>{isArabic ? "صلاحيات الأدوار" : "Role permissions"}<p>{isArabic ? "ما يستطيع كل دور القيام به داخل مساحة الإدارة." : "What each role can do inside the admin workspace."}</p></h2></div></div>
              <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>{isArabic ? "الصلاحية" : "Capability"}</th><th>{isArabic ? "المالك" : "Owner"}</th><th>{isArabic ? "مدير" : "Admin"}</th><th>{isArabic ? "محرر محتوى" : "Content editor"}</th><th>{isArabic ? "المتعلم" : "Learner"}</th></tr></thead><tbody>
                <tr><td>{isArabic ? "إدارة الحسابات والصلاحيات" : "Manage accounts and roles"}</td><td>✓</td><td>—</td><td>—</td><td>—</td></tr>
                <tr><td>{isArabic ? "إدارة التدريبات والدروس والملفات" : "Manage trainings, lessons, and files"}</td><td>✓</td><td>✓</td><td>✓</td><td>—</td></tr>
                <tr><td>{isArabic ? "إنشاء أكواد التسجيل" : "Generate enrollment codes"}</td><td>✓</td><td>✓</td><td>✓</td><td>—</td></tr>
                <tr><td>{isArabic ? "عرض بيانات المستخدمين والتقدم" : "View users and progress"}</td><td>✓</td><td>✓</td><td>✓</td><td>{isArabic ? "ذاتي" : "Own only"}</td></tr>
              </tbody></table></div>
            </div>
            <div className="admin-panel">
              <div className="admin-panel-header"><div><h2>{isArabic ? "ملفي الشخصي" : "My profile"}<p>{isArabic ? "حدّث اسم العرض أو كلمة المرور لحسابك." : "Update your display name or password."}</p></h2></div></div>
              <div className="admin-panel-body">
                <div className="account-details">
                  <div className="detail-row"><span>{isArabic ? "اسم المستخدم" : "Username"}</span><strong>{admin.username ? `@${admin.username}` : "—"}</strong></div>
                  <div className="detail-row"><span>{isArabic ? "البريد الإلكتروني" : "Email"}</span><strong>{admin.email}</strong></div>
                  <div className="detail-row"><span>{isArabic ? "رقم المستخدم" : "User ID"}</span><strong>{admin.userId}</strong></div>
                  <div className="detail-row"><span>{isArabic ? "الدور" : "Role"}</span><strong>{roleLabel(admin.role, isArabic)}</strong></div>
                </div>
                <form key={`name-${admin.name}`} className="admin-form-grid" style={{ marginBlockStart: "1rem" }} onSubmit={saveOwnerName}>
                  <div className="field"><label htmlFor="profile-name">{isArabic ? "اسم العرض" : "Display name"}</label><input id="profile-name" name="name" defaultValue={admin.name} minLength={2} maxLength={80} required /></div>
                  <button type="submit" className="button button-small" disabled={busy}><Icon name="check" size={14} />{isArabic ? "حفظ الاسم" : "Save name"}</button>
                </form>
                <form key={`password-${admin.username}`} className="admin-form-grid" style={{ marginBlockStart: ".25rem" }} onSubmit={saveOwnerPassword}>
                  <div className="field"><label htmlFor="profile-password">{isArabic ? "كلمة المرور الجديدة" : "New password"}</label><input id="profile-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></div>
                  <div className="field"><label htmlFor="profile-password-confirm">{isArabic ? "تأكيد كلمة المرور" : "Confirm password"}</label><input id="profile-password-confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></div>
                  <div className="field-full"><button type="submit" className="button button-small" disabled={busy}><Icon name="lock" size={14} />{isArabic ? "تحديث كلمة المرور" : "Update password"}</button></div>
                </form>
              </div>
            </div>
          </>
        )}
      </section>
      {message && <div className="toast" role="status">{message}</div>}
    </main>
  );
}

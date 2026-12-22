"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { showSiteSplash } from "@/components/site-splash";

type SessionUser = { name: string; userId: string; preview: boolean };
type LocaleContextValue = {
  isArabic: boolean;
  user: SessionUser | null;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);
const authEvent = "velix-auth-changed";

function subscribeUser(onStoreChange: () => void) {
  window.addEventListener(authEvent, onStoreChange);
  return () => window.removeEventListener(authEvent, onStoreChange);
}

function getUserSnapshot() {
  return sessionStorage.getItem("velix-session-user");
}

function getServerUserSnapshot() {
  return null;
}

export function useVelix() {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error("useVelix must be used inside SiteChrome");
  }
  return context;
}

export function startPreviewSession(user: Omit<SessionUser, "preview">) {
  sessionStorage.setItem("velix-session-user", JSON.stringify({ ...user, preview: true }));
  window.dispatchEvent(new Event(authEvent));
}

export function startLiveSession(user: Omit<SessionUser, "preview">) {
  sessionStorage.setItem("velix-session-user", JSON.stringify({ ...user, preview: false }));
  window.dispatchEvent(new Event(authEvent));
}

export function endPreviewSession() {
  sessionStorage.removeItem("velix-session-user");
  sessionStorage.removeItem("velix-preview-enrollments");
  window.dispatchEvent(new Event(authEvent));
}

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  const shapes: Record<string, ReactNode> = {
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20" /><path d="M8 7h8" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m7 10 5 5 5-5" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M8 13h8M8 17h8" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v3" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    play: <><path d="m8 5 12 7-12 7z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    settings: <><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1z" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    video: <><rect x="3" y="5" width="13" height="14" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  };

  return <svg {...common}>{shapes[name] ?? shapes.spark}</svg>;
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const userSnapshot = useSyncExternalStore(subscribeUser, getUserSnapshot, getServerUserSnapshot);
  const [menuOpen, setMenuOpen] = useState(false);
  const isArabic = true;
  const isAdmin = pathname.startsWith("/admin");

  const user = useMemo((): SessionUser | null => {
    if (!userSnapshot) return null;
    try {
      const parsed: unknown = JSON.parse(userSnapshot);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "name" in parsed &&
        typeof parsed.name === "string" &&
        "userId" in parsed &&
        typeof parsed.userId === "string" &&
        "preview" in parsed &&
        typeof parsed.preview === "boolean"
      ) {
        return { name: parsed.name, userId: parsed.userId, preview: parsed.preview };
      }
    } catch {
      return null;
    }
    return null;
  }, [userSnapshot]);

  const context = useMemo(
    () => ({
      isArabic,
      user,
    }),
    [isArabic, user],
  );

  return (
    <LocaleContext.Provider value={context}>
      {isAdmin ? (
        <div className="admin-frame">
          <header className="admin-topbar">
            <Link href="/" className="brand-lockup" aria-label="Velix home">
              <Image src="/velix-logo.jpg" alt="" width={42} height={42} className="brand-mark" />
              <span className="brand-name">Velix</span>
            </Link>
            <span className="admin-topbar-label">{isArabic ? "مساحة الإدارة" : "ADMIN WORKSPACE"}</span>
            <Link href="/" className="admin-exit-link">
              {isArabic ? "العودة للموقع" : "Back to website"}
              <Icon name="arrow" size={16} />
            </Link>
          </header>
          {children}
        </div>
      ) : (
        <>
          <a className="skip-link" href="#main-content">{isArabic ? "انتقل إلى المحتوى" : "Skip to content"}</a>
          <header className="site-header">
            <div className="site-header-inner">
              <Link href="/" className="brand-lockup" aria-label="Velix home">
                <Image src="/velix-logo.jpg" alt="" width={42} height={42} className="brand-mark" />
                <span className="brand-name">Velix</span>
              </Link>
              <button
                className="mobile-menu-toggle icon-button"
                aria-label={menuOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <Icon name={menuOpen ? "close" : "menu"} />
              </button>
              <nav className={`main-nav${menuOpen ? " is-open" : ""}`} aria-label={isArabic ? "التنقل الرئيسي" : "Main navigation"}>
                <Link href="/interactive" onClick={() => { setMenuOpen(false); showSiteSplash(); }}>{isArabic ? "تدريب تفاعلي" : "Interactive training"}</Link>
                <Link href="/online" onClick={() => { setMenuOpen(false); showSiteSplash(); }}>{isArabic ? "تدريب أونلاين" : "Online training"}</Link>
                <Link href="/#about" onClick={() => setMenuOpen(false)}>{isArabic ? "من نحن" : "About"}</Link>
              </nav>
              <div className="header-actions">
                {user ? (
                  <Link href="/account" className="user-chip">
                    <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                    <span className="user-chip-name">{user.name}</span>
                  </Link>
                ) : (
                  <>
                    <Link href="/login" className="sign-in-link">{isArabic ? "تسجيل الدخول" : "Sign in"}</Link>
                    <Link href="/register" className="button button-small">{isArabic ? "ابدأ الآن" : "Get started"}<Icon name="arrow" size={15} /></Link>
                  </>
                )}
              </div>
            </div>
          </header>
          {children}
          <footer className="site-footer">
            <div className="footer-main">
              <Link href="/" className="brand-lockup footer-brand-link" aria-label="Velix home">
                <Image src="/velix-logo.jpg" alt="" width={42} height={42} className="brand-mark" />
                <span className="brand-name">Velix</span>
              </Link>
              <nav className="footer-nav" aria-label={isArabic ? "روابط الفوتر" : "Footer links"}>
                <Link href="/">{isArabic ? "الرئيسية" : "Home"}</Link>
                <Link href="/interactive" onClick={showSiteSplash}>{isArabic ? "تدريب تفاعلي" : "Interactive training"}</Link>
                <Link href="/online" onClick={showSiteSplash}>{isArabic ? "تدريب أونلاين" : "Online training"}</Link>
                <Link href="/#about">{isArabic ? "من نحن" : "About"}</Link>
                <Link href={user ? "/account" : "/register"}>{user ? (isArabic ? "حسابي" : "My account") : (isArabic ? "ابدأ الآن" : "Get started")}</Link>
              </nav>
            </div>
            <div className="footer-bottom">
              <p className="footer-note">© {new Date().getFullYear()} Velix</p>
            </div>
          </footer>
        </>
      )}
    </LocaleContext.Provider>
  );
}

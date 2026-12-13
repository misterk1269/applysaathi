"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Briefcase,
  CheckSquare,
  FileCheck2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import {
  AssistantDock,
  clearAssistantHistory,
  type AssistantContext,
} from "@/components/AssistantDock";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LANG_COOKIE, MESSAGES, type Lang } from "@/lib/i18n";

const NAV_ITEMS = [
  { href: "/dashboard", key: "dashboard" as const, icon: LayoutDashboard },
  { href: "/profile", key: "profile" as const, icon: UserCheck },
  { href: "/documents", key: "documents" as const, icon: FolderOpen },
  { href: "/jobs", key: "jobs" as const, icon: Briefcase },
  { href: "/eligibility", key: "eligibility" as const, icon: ShieldCheck },
  { href: "/chat", key: "chat" as const, icon: MessageSquare },
  { href: "/applications", key: "applications" as const, icon: FileCheck2 },
  { href: "/apply", key: "apply" as const, icon: Sparkles },
  { href: "/settings", key: "settings" as const, icon: Settings },
];

export function AppShell({
  lang,
  onLangChange,
  userName,
  userPhone,
  assistant,
  children,
}: {
  lang: Lang;
  onLangChange: (next: Lang) => void;
  userName?: string | null;
  userPhone?: string | null;
  /** false = is page par side chatbot mat dikhao */
  assistant?: AssistantContext | false;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const t = MESSAGES[lang];

  function handleLanguageSwitch(next: Lang) {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
    onLangChange(next);
  }

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    clearAssistantHistory();
    localStorage.removeItem("as_autofill_payload");
    router.push("/");
    router.refresh();
  }

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#19c08f,#0c8a66)] text-sm font-extrabold text-white">
          A
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold tracking-tight text-white">
            Apply<span className="text-[#4ade80]">Saathi</span>
          </p>
          <p className="truncate text-[11px] text-slate-300">
            {userName || userPhone || "Candidate"}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ href, key, icon: Icon }) => {
          const active =
            pathname === href ||
            (href !== "/dashboard" && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setDrawerOpen(false)}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition ${
                active
                  ? "bg-ok text-white shadow-sm"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{t.nav[key]}</span>
            </Link>
          );
        })}

        <div className="pt-3">
          <Link
            href="/mock-portal"
            onClick={() => setDrawerOpen(false)}
            className={`flex min-h-11 items-center gap-3 rounded-xl border border-white/15 px-3.5 text-sm font-semibold transition ${
              pathname.startsWith("/mock-portal")
                ? "bg-white text-ink"
                : "text-slate-200 hover:bg-white/10"
            }`}
          >
            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t.nav.mockPortal}</span>
          </Link>
        </div>
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-rose-200 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden />
          <span>{t.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100dvh-3px)] bg-background lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 bg-[linear-gradient(180deg,#0f2547,#0a1a33)] lg:sticky lg:top-0 lg:block lg:h-[calc(100dvh-3px)]">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-[linear-gradient(180deg,#0f2547,#0a1a33)] shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3.5 right-3 grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              href="/dashboard"
              className="flex items-center gap-2 lg:hidden"
            >
              <span className="text-base font-extrabold text-ink">
                Apply<span className="text-ok">Saathi</span>
              </span>
            </Link>
            <span className="hidden text-xs font-medium text-muted lg:inline">
              {t.brandSub}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageToggle lang={lang} onChange={handleLanguageSwitch} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Nav */}
        <nav
          aria-label="Quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white/95 backdrop-blur-md lg:hidden"
        >
          {[
            { href: "/dashboard", key: "dashboard" as const, icon: LayoutDashboard },
            { href: "/jobs", key: "jobs" as const, icon: Briefcase },
            { href: "/chat", key: "chat" as const, icon: MessageSquare },
            { href: "/documents", key: "documents" as const, icon: FolderOpen },
            { href: "/apply", key: "apply" as const, icon: Sparkles },
          ].map(({ href, key, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold ${
                  active ? "text-ok" : "text-muted"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="truncate max-w-[64px]">{t.nav[key]}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {assistant !== false && <AssistantDock lang={lang} {...assistant} />}
    </div>
  );
}

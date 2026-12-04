"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { MagnifyingGlass, House, Plus, X } from "@phosphor-icons/react/dist/ssr";
import AuthView, { type AuthMode } from "@/components/auth-view";
import Logo from "@/components/logo";

type Open = (mode?: AuthMode, next?: string) => void;
const GuestAuth = createContext<Open>(() => {});
/** Mở view đăng nhập / đăng ký phủ lên trang (không chuyển trang). `next` = trang quay lại sau khi đăng nhập. */
export const useGuestAuth = () => useContext(GuestAuth);

const pill = "rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105";
const card = "rounded-lg bg-elevated p-5";

/** Khung app cho khách: header (Sign up / Log in), thư viện trống, banner "Preview" thay thanh player. */
export default function GuestShell({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<{ mode: AuthMode; next: string } | null>(null);
  const open: Open = useCallback((mode = "login", next = "/") => setAuth({ mode, next }), []);
  return (
    <GuestAuth value={open}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <header className="grid h-14 grid-cols-[1fr_auto_1fr] items-center px-4">
          <Logo />
          <div className="flex items-center gap-2">
            <button onClick={() => window.scrollTo(0, 0)} aria-label="Home" className="flex size-12 items-center justify-center rounded-full bg-elevated hover:scale-105">
              <House weight="fill" size={24} />
            </button>
            <button onClick={() => open()} className="flex h-12 w-[474px] max-w-[40vw] items-center gap-3 rounded-full bg-elevated px-4 text-left text-muted hover:bg-hover">
              <MagnifyingGlass size={22} />What do you want to play?
            </button>
          </div>
          <div className="flex items-center justify-end gap-6">
            <button onClick={() => open("signup")} className="font-bold text-muted hover:scale-105 hover:text-white">Sign up</button>
            <button onClick={() => open()} className={pill}>Log in</button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 gap-2 px-2 pb-2">
          <aside className="flex w-[22rem] shrink-0 flex-col rounded-lg bg-panel">
            <div className="flex items-center justify-between px-4 pt-4 pb-3">
              <h2 className="text-base font-bold">Your Library</h2>
              <button onClick={() => open()} className="flex items-center gap-2 rounded-full bg-elevated px-3 py-2 text-sm font-bold hover:bg-hover"><Plus size={16} />Create</button>
            </div>
            <div className="space-y-4 px-2 pt-4">
              <div className={card}>
                <p className="font-bold">Create your first playlist</p>
                <p className="mt-1 text-sm">It&apos;s easy, we&apos;ll help you</p>
                <button onClick={() => open()} className="mt-5 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-black hover:scale-105">Create playlist</button>
              </div>
              <div className={card}>
                <p className="font-bold">Save the songs you love</p>
                <p className="mt-1 text-sm">Log in to like songs and keep them in your library</p>
                <button onClick={() => open()} className="mt-5 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-black hover:scale-105">Log in</button>
              </div>
            </div>
          </aside>
          <main className="min-w-0 flex-1 overflow-y-auto rounded-lg bg-gradient-to-b from-[#222] to-panel to-40%">{children}</main>
        </div>

        <div className="mx-2 mb-2 flex items-center justify-between gap-4 rounded-lg bg-gradient-to-r from-[#af2896] to-[#509bf5] px-4 py-3">
          <div>
            <p className="text-sm font-bold">Preview of Hone</p>
            <p>Sign up to get unlimited songs. No credit card needed.</p>
          </div>
          <button onClick={() => open("signup")} className={`${pill} shrink-0`}>Sign up for free</button>
        </div>
      </div>

      {auth && (
        <div role="dialog" aria-modal className="fixed inset-0 z-50 overflow-hidden bg-panel">
          <button onClick={() => setAuth(null)} aria-label="Close" className="absolute top-4 right-4 flex size-10 items-center justify-center rounded-full hover:bg-white/10"><X size={22} /></button>
          <AuthView initial={auth.mode} next={auth.next} onClose={() => setAuth(null)} />
        </div>
      )}
    </GuestAuth>
  );
}

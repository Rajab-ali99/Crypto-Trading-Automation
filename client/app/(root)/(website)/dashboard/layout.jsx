"use client";
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCurrentUser } from '@/lib/hooks/useCurrentUser';
import { useLogout } from "@/lib/hooks/useLogout";
import {X, TrendingUp} from "lucide-react";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  FiHome,
  FiCpu,
  FiList,
  FiClock,
  FiLink,
  FiSettings,
  FiSun,
  FiMoon,
  FiMenu,
  FiLogOut
} from 'react-icons/fi';
import Loading from '@/components/dashboard/Loading';


export default function DashboardLayout({ children }) {
  const router = useRouter();

  const {
    data: user,
    isLoading,
    isError,
  } = useCurrentUser();
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const pathname = usePathname();
  const { mutate: logoutUser } = useLogout();
  useEffect(() => {
    if (!isLoading && isError) {
      router.replace('/auth/login');
    }
  }, [isLoading, isError, router]);
  useEffect(() => setMounted(true), []);

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: <FiHome className="text-xl" /> },
    { name: 'My Bot', path: '/dashboard/bot', icon: <FiCpu className="text-xl" /> },
    { name: 'Orders', path: '/dashboard/orders', icon: <FiList className="text-xl" /> },
    { name: 'History', path: '/dashboard/history', icon: <FiClock className="text-xl" /> },
    { name: 'Exchange', path: '/dashboard/exchange', icon: <FiLink className="text-xl" /> },
    { name: 'Settings', path: '/dashboard/settings', icon: <FiSettings className="text-xl" /> },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loading />
      </div>
    );
  }
  if (isError || !user) {
    return null;
  }




  return (
    <div className="h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors duration-300">


      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs transition-opacity md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200/80 bg-white transition-transform duration-300 ease-out dark:border-slate-800/80 dark:bg-slate-900 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } md:relative md:translate-x-0`}
      >
        {/* Brand Header — matched to h-20 so the border aligns with your topbar */}
        <div className="flex h-20 items-center justify-between border-b border-slate-200/80 px-5 dark:border-slate-800/80">
          <Link
            href="/"
            onClick={() => setSidebarOpen(false)}
            className="group flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/30 transition-transform duration-200 group-hover:scale-105 dark:bg-emerald-500/10 dark:text-emerald-400">
              <TrendingUp className="h-4 w-4 stroke-[2.5]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Bullish<span className="text-emerald-600 dark:text-emerald-400">Pixel</span>
            </h1>
          </Link>

          {/* Close button: mobile only */}
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          {navItems.map((item) => {
            const isActive = pathname === item.path;

            return (
              <Link
                key={item.name}
                href={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${isActive
                    ? "bg-emerald-500/10 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                  }`}
              >
                {/* Subtle Left Accent Bar */}
                {isActive && (
                  <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-emerald-500 dark:bg-emerald-400" />
                )}

                <span
                  className={`text-lg transition-colors ${isActive
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200"
                    }`}
                >
                  {item.icon}
                </span>

                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Minimal Status Footer */}
        <div className="border-t border-slate-200/80 px-5 py-4 dark:border-slate-800/80">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>Engine Ready</span>
            </div>
            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
              v1.0
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-20 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 sticky top-0 z-40">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="md:hidden p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FiMenu className="text-2xl" />
          </button>

          <div className="flex-1"></div> {/* Spacer */}

          <div className="flex items-center gap-4">
            <button onClick={() => logoutUser()} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              <FiLogOut className='text-red-500' />
            </button>
            {mounted && (

              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'dark' ? <FiSun className="text-xl" /> : <FiMoon className="text-xl" />}
              </button>
            )}

            <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 border border-green-200 dark:border-green-800 flex items-center justify-center font-bold text-green-700 dark:text-green-400">
              RA
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-6 md:p-8 flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
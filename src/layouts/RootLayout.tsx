import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { MotionConfig } from "motion/react";
import Navbar from "../components/Navbar";
import BottomTabBar from "../components/BottomTabBar";
import BlogSidebar from "../components/BlogSidebar";
import CommandPalette from "../components/CommandPalette";
import DevShortcuts from "../components/DevShortcuts";
import Footer from "../sections/Footer";
/* Heavy components are lazy-loaded so blog pages stay lightweight */
const WaveHexGrid = lazy(() => import("../components/WaveHexGrid"));
const CursorGlow = lazy(() => import("../components/CursorGlow"));
import { isTouchDevice } from "../hooks/useNearViewport";
import { useIdleReady } from "../hooks/useIdleReady";
import { useIsMobile } from "../hooks/useIsMobile";
import { tap } from "../lib/haptics";
import { isToasterWanted, onToasterWanted } from "../lib/toast";
import { canViewTransition, useRenderedLocation } from "../lib/routeTransition";
import {
  getSidebarCollapsed,
  setSidebarCollapsed,
  onSidebarCollapsedChange,
} from "../lib/blogSidebarState";

/* the cat is pure delight — her chunk waits for the first idle slot so
   entry paint never queues behind her */
const CatCompanion = lazy(() => import("../components/CatCompanion"));

/* sonner mounts on the first notify(): pages that never toast never pay */
const Toaster = lazy(() =>
  import("../components/ui/sonner").then((m) => ({ default: m.Toaster })),
);

const RootLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const rendered = useRenderedLocation() ?? location;
  /* /links is a standalone linktree — chrome (nav, footer, tab bar, cat)
     would crowd the stack, so the page stands alone */
  const quiet = rendered.pathname.startsWith("/links");
  const isBlog = rendered.pathname.startsWith("/blog");
  const isReading = rendered.pathname.startsWith("/blog/post/");
  const catReady = useIdleReady(1200);
  const isMobile = useIsMobile();
  /* the cat gets in the way of reading articles — she keeps
     company on home, links, and the blog directory explorer */
  const catHidden = isReading || (isMobile && isBlog);
  const [toasterWanted, setToasterWanted] = useState(isToasterWanted);

  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() =>
    isReading ? true : getSidebarCollapsed(),
  );

  useEffect(() => {
    if (isReading) {
      setSidebarCollapsed(true);
      setSidebarCollapsedState(true);
    } else if (rendered.pathname === "/blog") {
      setSidebarCollapsed(false);
      setSidebarCollapsedState(false);
    }
  }, [rendered.pathname, isReading]);

  useEffect(() => {
    return onSidebarCollapsedChange((collapsed) => {
      setSidebarCollapsedState(collapsed);
    });
  }, []);

  useEffect(
    () =>
      onToasterWanted(() => {
        /* deferred: a sync setState inside the effect trips the purity lint */
        void Promise.resolve().then(() => setToasterWanted(true));
      }),
    [],
  );

  // iOS-style edge-swipe back (sub-routes only; the nav drawer opens from the
  // right edge, so this never collides with it). Browsers that own the gesture
  // simply never deliver these events — harmless either way.
  useEffect(() => {
    if (location.pathname === "/" || !isTouchDevice()) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      tracking = t.clientX <= 24;
      startX = t.clientX;
      startY = t.clientY;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = Math.abs(t.clientY - startY);
      if (dx >= 100 && dy <= 70 && window.history.length > 1) {
        tap(12);
        navigate(-1);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [location.pathname, navigate]);

  return (
    /* Honor prefers reduced-motion for every motion/react interaction
        (whileTap springs below) without affecting view transitions. */
    <MotionConfig reducedMotion="user">
      {/* First tab stop: jump past the chrome to the page itself */}
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {/* Global ambient honeycomb — code-split so blog pages skip Three.js */}
      <Suspense fallback={null}>
        <WaveHexGrid />
      </Suspense>
      {/* Cursor glow — code-split, only interactive when needed */}
      <Suspense fallback={null}>
        <CursorGlow />
      </Suspense>
      {catReady && !quiet && !catHidden && (
        <Suspense fallback={null}>
          <CatCompanion />
        </Suspense>
      )}
      {!quiet && (rendered.pathname.startsWith("/blog") ? <BlogSidebar /> : <Navbar />)}
      <CommandPalette />
      <DevShortcuts />
      <div
        id="main"
        tabIndex={-1}
        key={rendered.pathname}
        className={`page-content transition-[padding] duration-200 ${canViewTransition ? undefined : "page-enter"} ${isBlog ? (sidebarCollapsed ? "md:pl-16" : "md:pl-64 lg:pl-72") : ""}`}
      >
        <Outlet />
      </div>
      {toasterWanted && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
      {!quiet && (
        <div className={`transition-[padding] duration-200 ${isBlog ? (sidebarCollapsed ? "md:pl-16" : "md:pl-64 lg:pl-72") : ""}`}>
          <Footer />
        </div>
      )}
      {!quiet && <BottomTabBar />}
    </MotionConfig>
  );
};

export default RootLayout;

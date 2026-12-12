import { useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { motion } from "motion/react";
import { tap } from "../lib/haptics";
import { scrollToTarget } from "../lib/smoothScroll";
import { Search } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import GitHubStar from "./GitHubStar";

const navLinks = [
  { link: "/", name: "Home" },
  { link: "/#work", name: "Projects" },
  { link: "/#experience", name: "Timeline" },
  { link: "/#skills", name: "Skills" },
  { link: "/blog", name: "Blog" },
  { link: "/links", name: "Links" },
];

/* Home sections in document order. The scroll-spy lights the last one to cross
   the reading line, so the pill tracks where you are, not just the URL — the
   mobile dock already behaves this way, so both bars tell the same story. */
const spySections = ["work", "experience", "skills", "contact"];

/* Sliding active pill — critically damped: a state change carries no momentum,
   so it settles without overshoot (damping ratio 1.0, response ≈ 0.3s). */
const pillTransition = {
  type: "spring",
  stiffness: 480,
  damping: 44,
  mass: 0.7,
} as const;

const isApplePlatform =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);

interface NavItemProps {
  link: string;
  name: string;
  active: boolean;
  onNavigate: (e: React.MouseEvent<HTMLAnchorElement>, link: string) => void;
}

/* Hoisted out of the component: a component recreated during render remounts on
   every scroll frame, which drops keyboard focus and restarts the pill's layout
   animation each time the bar re-renders. */
const NavItem = ({ link, name, active, onNavigate }: NavItemProps) => (
  <li className="relative">
    {active && (
      <motion.span
        layoutId="nav-active-pill"
        className="nav-active-pill"
        transition={pillTransition}
        aria-hidden="true"
      />
    )}
    <Link
      to={link}
      aria-current={active ? "page" : undefined}
      onClick={(e) => onNavigate(e, link)}
      className={`nav-link px-2.5 py-2 text-sm font-medium tracking-tight lg:px-3 ${
        active
          ? "text-foreground"
          : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
      }`}
    >
      {name}
    </Link>
  </li>
);

const Navbar = () => {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const { pathname } = useLocation();

  /* One rAF-throttled pass does both jobs: lift the island's material once the
     page moves under it, and track the section under the reading line. */
  useEffect(() => {
    let ticking = false;
    const measure = () => {
      ticking = false;
      setScrolled(window.scrollY > 10);
      if (pathname !== "/") return;
      const readingLine = window.innerHeight * 0.35;
      let current = "home";
      for (const id of spySections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= readingLine) current = id;
      }
      setActiveSection(current);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  const isActive = (link: string) => {
    const cut = link.indexOf("#");
    if (cut > -1) {
      const path = link.slice(0, cut) || "/";
      return pathname === path && activeSection === link.slice(cut + 1);
    }
    if (link === "/") return pathname === "/" && activeSection === "home";
    return pathname.startsWith(link);
  };

  const handleNavigate = (e: React.MouseEvent<HTMLAnchorElement>, link: string) => {
    tap(6);
    /* Re-clicking Home on the home page glides back to the top — the router's
       path fallback would otherwise land there in a single frame. The hash is
       left alone: the scroll-spy owns the pill, not the URL. */
    if (link === "/" && pathname === "/") {
      e.preventDefault();
      scrollToTarget(0, false, 0);
    }
  };

  return (
    <motion.header
      className="navbar fixed top-0 inset-x-0 z-[100] px-2 pt-2.5 sm:px-3 sm:pt-3"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.9 }}
    >
      <div
        className={`island-capsule mx-auto grid max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-2xl px-2.5 py-2.5 sm:gap-4 sm:rounded-full sm:px-4 sm:py-3 ${
          scrolled ? "island-scrolled" : ""
        }`}
      >
        {/* Light catching the top edge of the material */}
        <span className="navbar-hairline" aria-hidden="true" />

        {/* 1. Brand — wordmark yields to the links in the crowded md band */}
        <Link
          to="/"
          aria-label="Sachin Yadav — home"
          onClick={(e) => handleNavigate(e, "/")}
          className="navbar-brand justify-self-start"
          title="Sachin Yadav — home"
        >
          <span className="navbar-mark" aria-hidden="true">
            SY
          </span>
          <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-foreground md:hidden lg:inline">
            Sachin<span className="hidden lg:inline"> Yadav</span>
          </span>
        </Link>

        {/* 2. Desktop navigation (the dock owns screens below md) */}
        <nav className="hidden justify-self-center md:block" aria-label="Primary">
          <ul className="flex items-center gap-1">
            {navLinks.map((item) => (
              <NavItem
                key={item.link}
                link={item.link}
                name={item.name}
                active={isActive(item.link)}
                onNavigate={handleNavigate}
              />
            ))}
          </ul>
        </nav>

        {/* 3. Action cluster */}
        <div className="flex items-center justify-end gap-2">
          {/* Command palette */}
          <button
            type="button"
            onClick={() => {
              tap(6);
              window.dispatchEvent(new Event("palette-open"));
            }}
            className="nav-cmdk-btn group"
            aria-label="Open command palette"
            title="Search & commands"
          >
            <Search
              className="size-4 text-zinc-500 dark:text-zinc-400 group-hover:text-foreground transition-colors"
              aria-hidden="true"
            />
            <span className="hidden font-mono text-[11px] text-zinc-500 dark:text-zinc-400 group-hover:text-foreground transition-colors lg:inline">
              {isApplePlatform ? "⌘K" : "Ctrl K"}
            </span>
          </button>

          <ThemeToggle />

          {/* Hairline separates the tools from the CTA */}
          <span className="nav-divider hidden md:block" aria-hidden="true" />

          <Link
            to="/#contact"
            onClick={(e) => handleNavigate(e, "/#contact")}
            className="nav-contact hidden md:inline-flex"
          >
            Contact
          </Link>

          <GitHubStar />
        </div>
      </div>
    </motion.header>
  );
};

export default Navbar;

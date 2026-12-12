import { useEffect, useRef } from "react";
import { gsap } from "../lib/gsapSetup";
import { loadGsapExtras, type GsapExtras } from "../lib/gsapExtras";
import { useReducedMotion } from "../hooks/useReducedMotion";

const TitleHeader = ({ title, sub }: { title: string; sub?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const scope = ref.current;
    if (!scope) return;
    let cancelled = false;
    let split: InstanceType<GsapExtras["SplitText"]> | undefined;
    let tl: ReturnType<typeof gsap.timeline> | undefined;

    loadGsapExtras().then(({ SplitText }) => {
      if (cancelled) return;
      const titleEl = scope.querySelector(".th-title");
      if (!titleEl) return;

      split = new SplitText(titleEl, { type: "chars" });

      const st = { trigger: scope, start: "top 90%", once: true };
      tl = gsap.timeline({ scrollTrigger: st });
      tl.from(split.chars, {
        yPercent: 70,
        opacity: 0,
        duration: 0.35,
        ease: "power2.out",
        stagger: 0.014,
      });
    });

    return () => {
      cancelled = true;
      if (tl) {
        tl.scrollTrigger?.kill();
        tl.kill();
      }
      split?.revert();
    };
  }, [reduced]);

  return (
    <div ref={ref} className="flex flex-col items-center">
      <div className="flex items-center justify-center gap-2.5">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--nav-accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4 shrink-0 transition-transform duration-300 hover:rotate-45 hover:scale-125 cursor-pointer"
          aria-hidden="true"
        >
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07L19.07 4.93" />
        </svg>
        <div className="th-title font-semibold md:text-4xl text-2xl sm:text-3xl text-center text-foreground">
          {title}
        </div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--nav-accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4 shrink-0 transition-transform duration-300 hover:rotate-45 hover:scale-125 cursor-pointer"
          aria-hidden="true"
        >
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07L19.07 4.93" />
        </svg>
      </div>
      {sub && <p className="mt-1.5 text-xs text-zinc-400 text-center">{sub}</p>}
    </div>
  );
};

export default TitleHeader;

import { useRef } from "react";
import AnimatedCounter from "../components/AnimatedCounter";
import Button from "../components/Button";
import { lazy, Suspense } from "react";
import { useNearViewport } from "../hooks/useNearViewport";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useIdleReady } from "../hooks/useIdleReady";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { HeroModelPlaceholder } from "../components/HeroModels/HeroModelPlaceholder";

gsap.registerPlugin(ScrollTrigger);

const HeroExperience = lazy(
  () => import("../components/HeroModels/HeroExperience"),
);

/* The hero title is rendered as SVG text so every glyph can carry the
   Japanese-gradient vol 1 fill, a shimmer animation, and a crisp drop
   shadow that pops on both dark and light themes. */
const HeroTitle = () => (
  <svg
    className="hero-svg-text"
    viewBox="0 0 640 320"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Sachin Yadav — Engineer"
    role="img"
  >
    <defs>
      <linearGradient id="heroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F34297" className="grad-stop" />
        <stop offset="22%" stopColor="#FB81A2" className="grad-stop" />
        <stop offset="45%" stopColor="#FFE46D" className="grad-stop" />
        <stop offset="68%" stopColor="#6CCCED" className="grad-stop" />
        <stop offset="90%" stopColor="#39CDC2" className="grad-stop" />
        <stop offset="100%" stopColor="#004C8D" className="grad-stop" />
      </linearGradient>
      <filter id="heroGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="14" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    <text
      x="50%"
      y="42%"
      textAnchor="middle"
      className="text-[44px] sm:text-[64px] md:text-[80px] xl:text-[100px] font-black fill-current"
      fill="url(#heroGrad)"
      filter="url(#heroGlow)"
    >
      Engineering
    </text>
    <text
      x="50%"
      y="72%"
      textAnchor="middle"
      className="text-[20px] sm:text-[26px] md:text-[32px] font-semibold fill-current tracking-tight"
      fill="url(#heroGrad)"
      opacity={0.85}
    >
      into Seamless Experiences
    </text>
    <text
      x="50%"
      y="90%"
      textAnchor="middle"
      className="text-[12px] sm:text-[14px] font-medium fill-current tracking-wider"
      fill="url(#heroGrad)"
      opacity={0.6}
      letter-spacing="0.15em"
    >
      Full-Stack &bull; 3D Web &bull; Systems
    </text>
  </svg>
);

const Hero = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  /* Three.js mounts right after first paint without an artificial long freeze */
  const sceneReady = useIdleReady(100);
  const { ref: figureRef, visible: figureVisible } =
    useNearViewport<HTMLDivElement>("100px");

  useGSAP(
    () => {
      if (!reduced) {
        // SVG title rises in on load
        gsap.from(".hero-svg-text", {
          y: 30,
          opacity: 0,
          duration: 0.7,
          delay: 0.3,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
        gsap.from([".hero-sub", ".hero-layout .cta-wrapper"], {
          y: 14,
          opacity: 0,
          duration: 0.45,
          delay: 0.75,
          ease: "power2.out",
          stagger: 0.1,
          clearProps: "transform,opacity",
        });
      }

      // Subtle depth drift on the corner graphic (desktop only, transform-only).
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1280px) and (prefers-reduced-motion: no-preference)", () => {
        gsap.to(".hero-bg", {
          y: 64,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.4,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: sectionRef, dependencies: [reduced], revertOnUpdate: true },
  );

  return (
    <section id="hero" ref={sectionRef} className="relative overflow-hidden">
      <div className="hero-bg absolute top-0 left-0 z-10 pointer-events-none">
        <picture>
          <source srcSet="/images/bg.webp" type="image/webp" />
          <img
            src="/images/bg.png"
            alt="hero"
            width={418}
            height={327}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>
      <div className="hero-layout">
        <header className="flex flex-col w-full xl:w-[50%] 2xl:w-[50%] px-5 md:pl-20 md:pr-4 pt-20 sm:pt-24 md:pt-32">
          <div className="flex flex-col gap-6 sm:gap-7">
            <div className="hero-text relative z-10">
              <HeroTitle />
            </div>
            <p className="hero-sub text-sm sm:text-[15px] md:text-base font-light text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl relative z-10 tracking-normal">
              Hi, I&apos;m <span className="text-grad text-grad-hero font-medium">Sachin</span>, a 2nd Year Computer Engineering undergraduate building high-performance systems, backend APIs, and interactive 3D web experiences.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 z-10 w-full sm:w-auto">
              <Button
                text="See my work"
                className="cta-btn-grad w-full sm:w-60 md:w-64 h-14"
                id="counter"
              />
              <Button
                text="See my resume"
                href="https://docs.google.com/document/d/1RFTuBerLRMMHeu0Ac4GvaXu7lUuRUDXo/edit?usp=sharing"
                arrowImg="/images/arrow-right.svg"
                arrowAlt="resume link"
                className="cta-btn-grad w-full sm:w-60 md:w-64 h-14"
              />
            </div>
          </div>
        </header>
        <figure className="w-full xl:w-[48%] 2xl:w-[48%] px-4 xl:px-0 flex justify-center items-center">
          <div
            ref={figureRef}
            className="hero-3d-layout border-zinc-950 border-[0px] rounded-4xl mt-3 xl:mt-0 block"
          >
            {sceneReady ? (
              <Suspense fallback={<HeroModelPlaceholder />}>
                <HeroExperience active={figureVisible} />
              </Suspense>
            ) : (
              <HeroModelPlaceholder />
            )}
          </div>
        </figure>
      </div>
      <AnimatedCounter />
    </section>
  );
};

export default Hero;

<p align="center">
  <img src="public/images/fav.png" alt="Sachin Yadav" width="80" height="80" />
</p>

<h1 align="center">SACHIN YADAV</h1>

<p align="center"><strong>Official portfolio of Sachin Yadav — Full-Stack Developer</strong></p>

<p align="center"><em>Kinetic 3D Hero · Live Activity · Obsidian Blog · Knowledge Graph</em></p>

<p align="center">
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://tailwindcss.com"><img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" /></a>
  <a href="https://threejs.org"><img src="https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js&logoColor=white" alt="Three.js" /></a>
  <a href="https://gsap.com"><img src="https://img.shields.io/badge/GSAP-88CE02?style=flat-square&logo=greensock&logoColor=black" alt="GSAP" /></a>
  <a href="https://vite.dev"><img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" /></a>
  <a href="https://workers.cloudflare.com"><img src="https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" /></a>
</p>

<hr />

<p align="center"><strong>SACHIN YADAV — FULL-STACK DEVELOPER, BUILT WITH REACT &amp; WEBGL</strong></p>

<p align="center">REACT 19 · TYPESCRIPT · THREE.JS · GSAP · CLOUDFLARE WORKERS</p>

<p align="center">
  <a href="https://portfolio.samtagon777.workers.dev"><strong>Live Site</strong></a> ·
  4 Pages · Desktop 3D + Mobile Fallback
</p>

<hr />

## Build Timeline

| Date | Milestone | Preview |
| --- | --- | --- |
| 4 Jul 2026 | Contact form | <img src="Documentation/ScreenShots/12.png" alt="Contact form" width="360" /> |
| 3 Jul 2026 | GSAP experience timeline | <img src="Documentation/ScreenShots/10.png" alt="Experience timeline" width="360" /> |
| 3 Jul 2026 | 3D tech-stack models | <img src="Documentation/ScreenShots/11.png" alt="3D tech stack" width="360" /> |
| 2 Jul 2026 | Abilities UI and experience section | <img src="Documentation/ScreenShots/9.png" alt="Abilities and experience UI" width="360" /> |
| 1 Jul 2026 | Showcase and navbar | <img src="Documentation/ScreenShots/7.png" alt="Showcase and navbar" width="360" /> |
| 1 Jul 2026 | Marquee with react-icons | <img src="Documentation/ScreenShots/8.png" alt="Tech marquee" width="360" /> |
| 30 Jun 2026 | Character particle field | <img src="Documentation/ScreenShots/5.png" alt="Character particles" width="360" /> |
| 30 Jun 2026 | Showcase section UI | <img src="Documentation/ScreenShots/6.png" alt="Showcase UI" width="360" /> |
| 29 Jun 2026 | Three.js basic shapes | <img src="Documentation/ScreenShots/3.png" alt="Three.js shapes" width="360" /> |
| 29 Jun 2026 | GLTF to TSX pipeline | <img src="Documentation/ScreenShots/4.png" alt="GLTF to TSX" width="360" /> |
| 28 Jun 2026 | Project setup | <img src="Documentation/ScreenShots/1.png" alt="Project setup" width="360" /> |
| 28 Jun 2026 | Hero text | <img src="Documentation/ScreenShots/2.png" alt="Hero text" width="360" /> |

## Overview

A personal portfolio and technical blog for **Sachin Yadav**, a full-stack developer based in India. The site pairs a scroll-driven 3D hero with project case studies, a live coding-activity dashboard, an Obsidian-backed blog, and an interactive knowledge graph.

It ships as a single React application on **Cloudflare Workers**. The worker serves the SPA, proxies and edge-caches GitHub, LeetCode, and Codeforces data, and injects per-page Open Graph tags so social previews work without client-side JavaScript.

## Features

- **3D hero** — lazy-loaded React Three Fiber scene with custom models, scroll choreography, and a static mobile fallback.
- **Featured projects** — case-study cards with architecture notes, tech tags, and media modals.
- **Live activity** — GitHub contributions, open-source PRs, LeetCode stats, and Codeforces ratings fetched at the edge and cached.
- **Obsidian blog** — posts synced from a GitHub vault with wiki-links, backlinks, tags, folder tree, search, reading progress, and Mermaid diagrams.
- **Knowledge graph** — force-directed map of notes, folders, and wiki-links.
- **Contact and scheduling** — EmailJS contact form plus Cal.com booking embeds.
- **Polish** — command palette, dark/light theme, reduced-motion support, sitemap, and per-page SEO metadata.

## Tech Stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, React Router 7, Tailwind CSS 4 |
| 3D and motion | Three.js, React Three Fiber, Drei, Postprocessing, GSAP + ScrollTrigger, Motion, Lenis |
| Content | React Markdown, Remark/Rehype, Prism, Mermaid, react-force-graph-2d |
| Platform | Cloudflare Workers, Wrangler, KV, Vite 8 |
| Integrations | Cal.com, EmailJS |

## Getting Started

```bash
git clone https://github.com/SachinyadavAug20/portfolio.git
cd portfolio
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Environment

| Variable | Purpose |
| --- | --- |
| `VITE_SITE_URL` | Canonical site URL for SEO and Open Graph tags |
| `VITE_APP_EMAILJS_SERVICE_ID` | EmailJS service ID for the contact form |
| `VITE_APP_EMAILJS_TEMPLATE_ID` | EmailJS template ID |
| `VITE_APP_EMAILJS_PUBLIC_KEY` | EmailJS public key |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Generate sitemap and graph data, type-check, and build |
| `npm run preview` | Build and preview with Wrangler |
| `npm run lint` | Run ESLint |
| `npm run deploy` | Build and deploy to Cloudflare Workers |

## Project Structure

```text
src/
├── components/     UI, 3D models, activity cards, graph and blog widgets
├── sections/       Home-page sections (hero, work, activity, experience, contact)
├── pages/          Home, blog, graph, links, 404
├── blog/           Obsidian vault loader and Markdown pipeline
├── seo/            Client head manager and route metadata
├── lib/            Projects, activity fetchers, schema, motion helpers
├── data/           Open-source PR data
└── worker.js       Cloudflare Worker: API routes, SPA serving, OG injection
```

## Deployment

The site deploys to Cloudflare Workers.

```bash
npm run deploy
```

The worker serves `dist/client`, handles the `/api/*` activity and view-count routes, and injects page metadata. View counts use the `BLOG_VIEWS` KV namespace configured in `wrangler.jsonc`.

## License

Personal project by [Sachin Yadav](https://github.com/SachinyadavAug20). The code is shared for reference — please ask before reusing it.

# The Dark Chronicles — Workspace Rules

> **Cos'è questo file**: Videogioco platformer arcade 2D in pixel art (8 dimensioni, 4 boss, musica chiptune, classifica settimanale e orientamento orizzontale virtuale per Instagram In-App Browser).

- **Production URL**: `https://thedarkchronicles.vercel.app/` (8-dimension browser arcade platformer; admin/leaderboard at `#admin`).
- **Mobile & In-App Browser Invariants**:
  - Keep `maximum-scale=1, user-scalable=no` in `index.html`, `-webkit-user-select: none; touch-action: none` in `src/style/base.css`, multi-touch pointer events + `touchstart/touchend/dblclick` guards in `src/ui/MobileControls.js`, and `installAntiZoomGuards()` in `src/main.js`.
  - Keep **Virtual Landscape Mode** (`html.ra-virtual-landscape`, `Renderer._resize()` reading `clientWidth`/`clientHeight`, `OrientationOverlay.js` primary `"Ruota schermo (Orizzontale)"` CTA + in-app browser hint) intact for Instagram/TikTok WebViews.
- **Verification**: Always run `npm test` (including `levels`, `art`, `audio`, `viewports`) and `npm run build` before `git -c http.sslBackend=openssl push origin main`.
- **No-Limits Improvement Mindset**: Never settle for a simple playable build. Continuously raise game feel, pixel-art atmosphere, boss choreography, chiptune energy, and mobile touch/in-app browser polish without artificial creative limits.

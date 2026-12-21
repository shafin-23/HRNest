import { motion } from 'framer-motion';

const WINDOWS = [
  // Tower 1 (left)
  { x: 34, y: 230, w: 12, h: 8, delay: 0.2, accent: false },
  { x: 54, y: 230, w: 12, h: 8, delay: 1.4, accent: true },
  { x: 34, y: 250, w: 12, h: 8, delay: 0.8, accent: false },
  { x: 54, y: 250, w: 12, h: 8, delay: 2.1, accent: false },
  { x: 34, y: 270, w: 12, h: 8, delay: 1.7, accent: true },
  { x: 54, y: 290, w: 12, h: 8, delay: 0.5, accent: false },
  // Tower 2 (mid-left tall glass HQ)
  { x: 118, y: 148, w: 18, h: 10, delay: 0.4, accent: true },
  { x: 144, y: 148, w: 18, h: 10, delay: 1.9, accent: false },
  { x: 170, y: 148, w: 18, h: 10, delay: 0.9, accent: false },
  { x: 118, y: 170, w: 18, h: 10, delay: 2.3, accent: false },
  { x: 144, y: 170, w: 18, h: 10, delay: 0.6, accent: true },
  { x: 170, y: 170, w: 18, h: 10, delay: 1.5, accent: false },
  { x: 118, y: 192, w: 18, h: 10, delay: 1.1, accent: false },
  { x: 144, y: 192, w: 18, h: 10, delay: 2.7, accent: false },
  { x: 170, y: 192, w: 18, h: 10, delay: 0.3, accent: true },
  { x: 118, y: 214, w: 18, h: 10, delay: 1.8, accent: false },
  { x: 170, y: 214, w: 18, h: 10, delay: 1.0, accent: false },
  // Tower 3 (center-right modern terraced office)
  { x: 266, y: 178, w: 24, h: 9, delay: 0.7, accent: false },
  { x: 298, y: 178, w: 24, h: 9, delay: 2.0, accent: true },
  { x: 266, y: 200, w: 24, h: 9, delay: 1.3, accent: true },
  { x: 298, y: 200, w: 24, h: 9, delay: 0.2, accent: false },
  { x: 266, y: 222, w: 24, h: 9, delay: 2.4, accent: false },
  { x: 298, y: 222, w: 24, h: 9, delay: 1.1, accent: false },
  { x: 266, y: 244, w: 24, h: 9, delay: 0.9, accent: true },
  // Tower 4 (right)
  { x: 392, y: 120, w: 20, h: 10, delay: 0.5, accent: false },
  { x: 420, y: 120, w: 20, h: 10, delay: 1.6, accent: true },
  { x: 448, y: 120, w: 20, h: 10, delay: 2.5, accent: false },
  { x: 392, y: 144, w: 20, h: 10, delay: 1.2, accent: true },
  { x: 420, y: 144, w: 20, h: 10, delay: 0.4, accent: false },
  { x: 448, y: 144, w: 20, h: 10, delay: 2.2, accent: false },
  { x: 392, y: 168, w: 20, h: 10, delay: 1.9, accent: false },
  { x: 420, y: 168, w: 20, h: 10, delay: 0.8, accent: true },
  { x: 448, y: 168, w: 20, h: 10, delay: 1.5, accent: false },
  { x: 392, y: 192, w: 20, h: 10, delay: 2.6, accent: false },
  { x: 448, y: 192, w: 20, h: 10, delay: 0.3, accent: true },
  { x: 420, y: 216, w: 20, h: 10, delay: 1.4, accent: false },
  // Tower 5 (far right)
  { x: 522, y: 186, w: 16, h: 9, delay: 0.6, accent: true },
  { x: 546, y: 186, w: 16, h: 9, delay: 2.0, accent: false },
  { x: 522, y: 208, w: 16, h: 9, delay: 1.5, accent: false },
  { x: 546, y: 208, w: 16, h: 9, delay: 0.9, accent: true },
  { x: 522, y: 230, w: 16, h: 9, delay: 2.3, accent: false },
  { x: 546, y: 252, w: 16, h: 9, delay: 1.1, accent: false },
];

const AMBIENT_NODES = [
  { cx: 148, cy: 112, r: 3.5, delay: 0 },
  { cx: 295, cy: 136, r: 4, delay: 0.8 },
  { cx: 430, cy: 86, r: 4.5, delay: 1.5 },
  { cx: 534, cy: 148, r: 3.5, delay: 2.1 },
];

export function OfficeHeroBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Ambient Animated Emerald & Slate Aurora Glows */}
      <motion.div
        animate={{ opacity: [0.34, 0.52, 0.34], x: [0, 18, 0], y: [0, -12, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#057A55]/50 blur-3xl"
      />
      <motion.div
        animate={{ opacity: [0.28, 0.44, 0.28], x: [0, -22, 0], y: [0, 14, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}
        className="absolute right-[-5rem] bottom-6 h-[26rem] w-[26rem] rounded-full bg-emerald-400/30 blur-3xl"
      />
      <motion.div
        animate={{ opacity: [0.16, 0.28, 0.16] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
        className="absolute top-1/4 right-1/5 h-80 w-80 rounded-full bg-sky-400/25 blur-3xl"
      />

      {/* Subtle Architectural Blueprint Grid */}
      <div
        className="absolute inset-0 opacity-[0.09]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      {/* Animated Modern Office Environment SVG Scene */}
      <svg
        viewBox="0 0 600 440"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full opacity-85"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="officeTowerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#263854" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#132038" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="glassBeam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
            <stop offset="50%" stopColor="#6EE7B7" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="deskFloorGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Connected Workplace Collaboration Network Arcs above Skyline */}
        <motion.path
          d="M 148 112 Q 222 72 295 136 T 430 86 T 534 148"
          stroke="url(#glassBeam)"
          strokeWidth="1.8"
          strokeDasharray="6 6"
          animate={{ strokeDashoffset: [0, -48] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        />

        {/* Pulsing Team Hub Nodes */}
        {AMBIENT_NODES.map((node, i) => (
          <g key={i}>
            <motion.circle
              cx={node.cx}
              cy={node.cy}
              r={node.r + 8}
              stroke="#6EE7B7"
              strokeWidth="1.3"
              animate={{ opacity: [0.1, 0.65, 0.1], scale: [0.75, 1.4, 0.75] }}
              transition={{ duration: 3.6, repeat: Infinity, delay: node.delay, ease: 'easeInOut' }}
              style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
            />
            <circle cx={node.cx} cy={node.cy} r={node.r} fill="#6EE7B7" fillOpacity="0.95" />
          </g>
        ))}

        {/* Modern Glass Office Towers Silhouette */}
        {/* Tower 1 */}
        <rect
          x="22"
          y="214"
          width="58"
          height="226"
          rx="4"
          fill="url(#officeTowerGrad)"
          stroke="#64748B"
          strokeOpacity="0.65"
        />
        {/* Tower 2 — Tall Corporate Glass HQ */}
        <rect
          x="104"
          y="130"
          width="98"
          height="310"
          rx="6"
          fill="url(#officeTowerGrad)"
          stroke="#64748B"
          strokeOpacity="0.75"
        />
        <line x1="153" y1="104" x2="153" y2="130" stroke="#6EE7B7" strokeOpacity="0.65" strokeWidth="1.8" />

        {/* Tower 3 — Mid Open-Plan Office */}
        <rect
          x="250"
          y="162"
          width="88"
          height="278"
          rx="5"
          fill="url(#officeTowerGrad)"
          stroke="#64748B"
          strokeOpacity="0.7"
        />
        {/* Tower 4 — Main Flagship Glass Tower */}
        <rect
          x="378"
          y="102"
          width="104"
          height="338"
          rx="6"
          fill="url(#officeTowerGrad)"
          stroke="#64748B"
          strokeOpacity="0.8"
        />
        {/* Tower 5 — Right Annex */}
        <rect
          x="508"
          y="170"
          width="68"
          height="270"
          rx="5"
          fill="url(#officeTowerGrad)"
          stroke="#64748B"
          strokeOpacity="0.65"
        />

        {/* Gently Breathing Illuminated Office Windows */}
        {WINDOWS.map((win, idx) => (
          <motion.rect
            key={idx}
            x={win.x}
            y={win.y}
            width={win.w}
            height={win.h}
            rx="1.5"
            fill={win.accent ? '#6EE7B7' : '#E2E8F0'}
            animate={{
              opacity: win.accent ? [0.35, 0.85, 0.35] : [0.22, 0.55, 0.22],
            }}
            transition={{
              duration: 4.5 + (idx % 4),
              repeat: Infinity,
              delay: win.delay,
              ease: 'easeInOut',
            }}
          />
        ))}

        {/* Foreground Modern Open-Office Workspace Floor & Desks Silhouette */}
        <rect x="0" y="340" width="600" height="100" fill="url(#deskFloorGlow)" />
        <line x1="0" y1="358" x2="600" y2="358" stroke="#6EE7B7" strokeOpacity="0.4" strokeWidth="1.2" />

        {/* Minimalist Office Workstation 1 (Left) */}
        <g opacity="0.85">
          <rect x="48" y="348" width="96" height="5" rx="2" fill="#475569" />
          <rect x="64" y="353" width="3" height="24" fill="#334155" />
          <rect x="126" y="353" width="3" height="24" fill="#334155" />
          {/* Monitor */}
          <rect x="82" y="324" width="30" height="19" rx="2" fill="#1E293B" stroke="#6EE7B7" strokeOpacity="0.75" />
          <motion.rect
            x="86"
            y="328"
            width="22"
            height="11"
            rx="1"
            fill="#6EE7B7"
            animate={{ opacity: [0.28, 0.65, 0.28] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          />
          <rect x="95" y="343" width="4" height="5" fill="#64748B" />
          {/* Office Plant */}
          <rect x="148" y="338" width="12" height="14" rx="2" fill="#334155" />
          <path d="M154 338 C148 326 144 328 152 320 C158 328 162 324 154 338Z" fill="#10B981" fillOpacity="0.9" />
        </g>

        {/* Minimalist Conference Room Glass Partition & Table (Right) */}
        <g opacity="0.88">
          <rect x="366" y="294" width="186" height="64" rx="4" stroke="#64748B" strokeOpacity="0.7" fill="#16253E" fillOpacity="0.55" />
          {/* Presentation Screen inside glass room */}
          <rect x="430" y="308" width="58" height="30" rx="2.5" fill="#1E293B" stroke="#6EE7B7" strokeOpacity="0.8" />
          {/* Animated mini bar chart inside conference display */}
          <motion.rect
            x="440"
            y="324"
            width="6"
            height="10"
            rx="1"
            fill="#6EE7B7"
            animate={{ height: [6, 12, 6], y: [328, 322, 328] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.rect
            x="451"
            y="318"
            width="6"
            height="16"
            rx="1"
            fill="#6EE7B7"
            animate={{ height: [10, 17, 10], y: [324, 317, 324] }}
            transition={{ duration: 3.5, repeat: Infinity, delay: 0.4, ease: 'easeInOut' }}
          />
          <motion.rect
            x="462"
            y="314"
            width="6"
            height="20"
            rx="1"
            fill="#34D399"
            animate={{ height: [14, 20, 14], y: [320, 314, 320] }}
            transition={{ duration: 3.5, repeat: Infinity, delay: 0.8, ease: 'easeInOut' }}
          />
          <motion.rect
            x="473"
            y="320"
            width="6"
            height="14"
            rx="1"
            fill="#6EE7B7"
            animate={{ height: [9, 15, 9], y: [325, 319, 325] }}
            transition={{ duration: 3.5, repeat: Infinity, delay: 1.2, ease: 'easeInOut' }}
          />
          {/* Conference Table */}
          <rect x="400" y="352" width="118" height="6" rx="2" fill="#475569" />
        </g>

        {/* Subtle Sweeping Glass Reflection Light */}
        <motion.rect
          x="-120"
          y="0"
          width="110"
          height="440"
          fill="url(#glassBeam)"
          opacity="0.18"
          style={{ transform: 'skewX(-18deg)' }}
          animate={{ x: [-140, 740] }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut', repeatDelay: 2.5 }}
        />
      </svg>

      {/* Lighter Gradient Readability Scrim — Keeps Headline Crisp While Office Scene Shines */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/62 via-[#0F172A]/36 to-[#0F172A]/20" />
    </div>
  );
}

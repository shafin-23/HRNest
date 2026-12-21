import { animate, motion } from 'framer-motion';
import React, { useEffect, useState } from 'react';

export const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function PageTransition({
  children,
  className = 'space-y-6',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({
  value,
  formatter,
  duration = 0.7,
}: {
  value: number;
  formatter?: (n: number) => string;
  duration?: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration,
      ease: EASE_SMOOTH,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration]);

  return <>{formatter ? formatter(display) : display.toLocaleString('en-US')}</>;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="skeleton-shimmer h-3.5 w-24 rounded-md" />
      <div className="skeleton-shimmer mt-3.5 h-8 w-20 rounded-lg" />
      {lines >= 3 && <div className="skeleton-shimmer mt-3 h-3 w-28 rounded-md" />}
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
        <div className="flex gap-6">
          {Array.from({ length: cols }).map((_, idx) => (
            <div key={idx} className="skeleton-shimmer h-3 w-20 rounded" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="flex items-center gap-6 px-6 py-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div
                key={cIdx}
                className={`skeleton-shimmer h-4 rounded ${cIdx === 0 ? 'w-40' : 'w-24'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

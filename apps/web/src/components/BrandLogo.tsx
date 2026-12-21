import { motion } from 'framer-motion';

interface BrandLogoProps {
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

export function BrandLogo({ theme = 'dark', size = 'md', animated = true }: BrandLogoProps) {
  const iconBox =
    size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-xl';

  if (!animated) {
    return (
      <div className="inline-flex items-center gap-2.5 select-none">
        <div
          className={`relative flex ${iconBox} shrink-0 items-center justify-center bg-[#057A55] shadow-sm ring-1 ring-emerald-400/30`}
        >
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-white" fill="none" aria-hidden="true">
            <path d="M5 17V7h3v3.8h8V7h3v10h-3v-3.7H8V17H5Z" fill="currentColor" />
          </svg>
          <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#34D399]" />
        </div>
        <span
          className={`${textSize} font-bold tracking-tight ${
            theme === 'dark' ? 'text-white' : 'text-slate-900'
          }`}
        >
          HR<span className={theme === 'dark' ? 'text-[#34D399]' : 'text-[#057A55]'}>Nest</span>
        </span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      whileHover="hover"
      className="group inline-flex cursor-pointer items-center gap-2.5 select-none"
    >
      <motion.div
        variants={{
          hover: { scale: 1.07, rotate: -4 },
        }}
        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
        className={`relative flex ${iconBox} shrink-0 items-center justify-center bg-[#057A55] shadow-sm ring-1 ring-emerald-400/30 transition-shadow group-hover:shadow-md group-hover:shadow-emerald-500/30`}
      >
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-white" fill="none" aria-hidden="true">
          <path d="M5 17V7h3v3.8h8V7h3v10h-3v-3.7H8V17H5Z" fill="currentColor" />
        </svg>

        {/* Breathing Live Mint Dot */}
        <span
          className={`absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-full border-2 ${
            theme === 'dark' ? 'border-[#0F172A]' : 'border-white'
          } bg-[#34D399]`}
        >
          <motion.span
            animate={{ scale: [1, 2.2, 1], opacity: [0.7, 0, 0.7] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-full rounded-full bg-[#34D399]"
          />
        </span>
      </motion.div>

      <span
        className={`${textSize} inline-flex items-baseline font-bold tracking-tight ${
          theme === 'dark' ? 'text-white' : 'text-slate-900'
        }`}
      >
        <motion.span
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
        >
          HR
        </motion.span>
        <motion.span
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35, delay: 0.14 }}
          className={theme === 'dark' ? 'brand-nest-dark' : 'brand-nest-light'}
        >
          Nest
        </motion.span>
      </span>
    </motion.div>
  );
}

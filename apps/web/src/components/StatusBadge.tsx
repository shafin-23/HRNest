interface StatusBadgeProps {
  label: string;
  variant: 'green' | 'amber' | 'slate' | 'red';
}

const STYLES: Record<StatusBadgeProps['variant'], string> = {
  green: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  slate: 'bg-slate-200/80 text-slate-600',
  red: 'bg-rose-100 text-rose-700',
};

export function StatusBadge({ label, variant }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap ${STYLES[variant]}`}
    >
      {label}
    </span>
  );
}

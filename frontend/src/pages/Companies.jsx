import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { api, fmtCurrency } from '@/lib/api';
import { COMPANIES } from '@/constants/testIds';
import { ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';

const HEADER_THEMES = [
  {
    bg: 'from-slate-100 via-slate-50 to-white dark:from-slate-800 dark:via-slate-900 dark:to-slate-950',
    text: 'text-slate-800 dark:text-slate-100',
  },
  {
    bg: 'from-blue-100 via-indigo-50 to-white dark:from-blue-950 dark:via-indigo-950 dark:to-slate-950',
    text: 'text-blue-900 dark:text-blue-200',
  },
  {
    bg: 'from-teal-100 via-cyan-50 to-white dark:from-teal-950 dark:via-cyan-950 dark:to-slate-950',
    text: 'text-teal-900 dark:text-teal-200',
  },
  {
    bg: 'from-amber-100 via-orange-50 to-white dark:from-amber-950 dark:via-orange-950 dark:to-slate-950',
    text: 'text-amber-900 dark:text-amber-200',
  },
  {
    bg: 'from-rose-100 via-pink-50 to-white dark:from-rose-950 dark:via-pink-950 dark:to-slate-950',
    text: 'text-rose-900 dark:text-rose-200',
  },
  {
    bg: 'from-emerald-100 via-green-50 to-white dark:from-emerald-950 dark:via-green-950 dark:to-slate-950',
    text: 'text-emerald-900 dark:text-emerald-200',
  },
  {
    bg: 'from-violet-100 via-purple-50 to-white dark:from-violet-950 dark:via-purple-950 dark:to-slate-950',
    text: 'text-violet-900 dark:text-violet-200',
  },
  {
    bg: 'from-zinc-100 via-stone-50 to-white dark:from-zinc-900 dark:via-stone-900 dark:to-zinc-950',
    text: 'text-zinc-800 dark:text-zinc-200',
  },
];

export default function Companies() {
  const { data, isLoading } = useQuery({
    queryKey: ['by-company'],
    queryFn: async () => (await api.get('/dashboard/by-company')).data,
  });
  const rows = data?.companies || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
          Companies
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Financial snapshot of all{' '}
          <span className="text-foreground font-medium">
            {rows.length || 11}
          </span>{' '}
          sub-companies under Gitanjali Trade.
        </p>
      </div>

      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        data-testid={COMPANIES.grid}
      >
        {(isLoading ? Array.from({ length: 11 }) : rows).map((r, i) => {
          const c = r?.company || {};
          const theme = HEADER_THEMES[i % HEADER_THEMES.length];
          return (
            <motion.div
              key={c.id || i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.02 }}
            >
              <Link
                to={`/companies/${c.id || ''}`}
                data-testid={COMPANIES.card(c.slug || `placeholder-${i}`)}
              >
                <Card className="overflow-hidden border-border hover:-translate-y-[2px] hover:shadow-sm transition-all duration-200 group">
                  {/* Header w/ company name */}
                  <div
                    className={`relative h-28 overflow-hidden border-b border-border bg-gradient-to-br ${theme.bg}`}
                  >
                    <div className="relative w-full h-full grid place-items-center px-4">
                      <span
                        className={`font-display text-center text-lg font-semibold tracking-tight leading-tight ${theme.text}`}
                      >
                        {c.name || <span className="opacity-30">Loading…</span>}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
                          {c.slug}
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-all" />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
                      <Stat
                        label="Revenue"
                        value={r?.total_earnings}
                        positive
                      />
                      <Stat label="Expenses" value={r?.total_expenses} />
                      <Stat label="Payable" value={r?.total_payable} warn />
                      <Stat label="Receiv." value={r?.total_receivable} />
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border">
                      <span className="text-[11px] text-muted-foreground uppercase tracking-wide">
                        Net Profit
                      </span>
                      <span
                        className={`font-display num text-sm font-semibold ${(r?.net_profit ?? 0) >= 0 ? 'text-[hsl(var(--brand-green))]' : 'text-[hsl(var(--status-negative))]'}`}
                      >
                        {fmtCurrency(r?.net_profit || 0)}
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value, positive, warn }) {
  const color = positive
    ? 'text-[hsl(var(--brand-green))]'
    : warn
      ? 'text-[hsl(var(--status-warning))]'
      : 'text-foreground';
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={`text-sm font-medium num ${color}`}>
        {fmtCurrency(value || 0)}
      </div>
    </div>
  );
}

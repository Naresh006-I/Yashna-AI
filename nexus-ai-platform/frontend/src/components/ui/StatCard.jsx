import React from 'react'
import clsx from 'clsx'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'

export default function StatCard({ icon: Icon, label, value, unit, change, trend, color = 'blue', subtitle }) {
  const colorMap = {
    blue:   { ring: 'border-slate-200', icon: 'bg-blue-50 text-[#155EEF] border border-blue-100' },
    green:  { ring: 'border-slate-200', icon: 'bg-emerald-50 text-emerald-600 border border-emerald-100' },
    red:    { ring: 'border-slate-200', icon: 'bg-red-50 text-red-600 border border-red-100' },
    amber:  { ring: 'border-slate-200', icon: 'bg-amber-50 text-amber-600 border border-amber-100' },
    purple: { ring: 'border-slate-200', icon: 'bg-indigo-50 text-indigo-600 border border-indigo-100' },
  }

  const c = colorMap[color] || colorMap.blue
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus
  const trendColor = trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-red-600' : 'text-slate-400'

  return (
    <div className={clsx(
      'glass-card p-5 transition-all duration-200 cursor-default hover:shadow-md hover:border-blue-200',
      c.ring
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className={clsx('p-2.5 rounded-xl', c.icon)}>
          <Icon size={20} />
        </div>
        {change !== undefined && (
          <div className={clsx('flex items-center gap-1 text-xs font-semibold', trendColor)}>
            <TrendIcon size={12} />
            <span>{change}</span>
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-bold text-slate-950">{value}</span>
          {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
        </div>
        <p className="text-sm font-semibold text-slate-800 mt-0.5">{label}</p>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
  )
}

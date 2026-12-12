import React from 'react'
import clsx from 'clsx'

const VARIANTS = {
  default: 'bg-slate-100 text-slate-700 border-slate-200',
  blue:    'bg-blue-50 text-[#155EEF] border-blue-200',
  green:   'bg-emerald-50 text-emerald-700 border-emerald-200',
  red:     'bg-red-50 text-red-700 border-red-200',
  amber:   'bg-amber-50 text-amber-800 border-amber-200',
  purple:  'bg-indigo-50 text-indigo-700 border-indigo-200',
}

export default function Badge({ children, variant = 'default', className }) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border',
      VARIANTS[variant],
      className
    )}>
      {children}
    </span>
  )
}

import React from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Info, Zap, MapPin, Clock, ArrowRight, CheckCircle2 } from 'lucide-react'
import clsx from 'clsx'
import { formatDistanceToNow } from 'date-fns'
import { useRouteStore } from '../../store/routeStore'

const SEVERITY_CONFIG = {
  critical: {
    icon: Zap,
    wrapper: 'bg-red-50/70 border-red-200',
    iconClass: 'text-red-600 bg-red-100',
    badge: 'bg-red-100 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
  warning: {
    icon: AlertTriangle,
    wrapper: 'bg-amber-50/70 border-amber-200',
    iconClass: 'text-amber-600 bg-amber-100',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  info: {
    icon: Info,
    wrapper: 'bg-blue-50/70 border-blue-200',
    iconClass: 'text-[#155EEF] bg-blue-100',
    badge: 'bg-blue-100 text-[#0D3B82] border-blue-200',
    dot: 'bg-[#155EEF]',
  },
}

export default function AlertCard({ alert, compact = false, onResolve }) {
  const navigate = useNavigate()
  const { setOrigin, setDestination, setMode } = useRouteStore()
  const cfg = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.info
  const Icon = cfg.icon

  const handleFindDetour = () => {
    const city = (alert.location || '').split(',')[0].trim()
    setOrigin(city === 'Guwahati' ? 'Silchar' : 'Guwahati')
    setDestination(city || 'Tawang')
    setMode('safest')
    navigate('/routes')
  }

  return (
    <div
      className={clsx(
        'border rounded-xl transition-all duration-200 hover:shadow-sm',
        cfg.wrapper,
        compact ? 'p-3' : 'p-4'
      )}
    >
      <div className="flex items-start gap-3">
        <div className={clsx('p-2 rounded-lg shrink-0', cfg.iconClass)}>
          <Icon size={compact ? 14 : 16} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={clsx('stat-badge border', cfg.badge)}>
              <span className={clsx('w-1.5 h-1.5 rounded-full animate-pulse', cfg.dot)} />
              {alert.severity.toUpperCase()}
            </span>
            <span className="text-xs text-slate-600 flex items-center gap-1">
              <MapPin size={10} />
              {alert.location}
            </span>
            {alert.blocked && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700 border border-red-200">
                ROAD BLOCKED
              </span>
            )}
          </div>

          <p className="font-bold text-slate-950 mt-1.5 text-sm">{alert.title}</p>

          {!compact && (
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{alert.description}</p>
          )}

          <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Clock size={10} />
              {formatDistanceToNow(new Date(alert.timestamp), { addSuffix: true })}
              {alert.delay_minutes > 0 && ` · +${alert.delay_minutes}m delay`}
            </span>

            {!compact && (
              <div className="flex items-center gap-3">
                {onResolve && (
                  <button
                    onClick={() => onResolve(alert.id)}
                    className="flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-800 font-semibold transition-colors"
                  >
                    <CheckCircle2 size={12} /> Resolve
                  </button>
                )}
                <button
                  onClick={handleFindDetour}
                  className="flex items-center gap-1 text-xs text-[#155EEF] hover:text-[#0D3B82] font-semibold transition-colors"
                >
                  Find safe detour <ArrowRight size={11} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {!compact && alert.recommendation && (
        <div className="mt-3 pt-3 border-t border-slate-200/80">
          <p className="text-xs text-slate-700">
            <span className="font-bold text-slate-900">Recommended Action: </span>
            {alert.recommendation}
          </p>
        </div>
      )}
    </div>
  )
}

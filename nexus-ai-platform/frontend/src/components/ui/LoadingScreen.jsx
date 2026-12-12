import React from 'react'

export default function LoadingScreen() {
  return (
    <div className="flex items-center justify-center h-screen bg-slate-50">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-lg p-1.5 overflow-hidden">
            <img src="/logo.png" alt="Yashna Ai Logo" className="w-full h-full object-contain" />
          </div>
        </div>
        <div className="text-center">
          <p className="text-lg font-bold text-slate-950">Yashna Ai</p>
          <p className="text-xs text-slate-500 mt-1">Loading platform…</p>
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-[#155EEF] animate-bounce"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

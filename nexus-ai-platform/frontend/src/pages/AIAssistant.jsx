import React, { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Bot, Send, Sparkles, Navigation, Compass, AlertTriangle, User, ArrowRight
} from 'lucide-react'
import clsx from 'clsx'
import { assistantService } from '../services/assistantService'
import { useRouteStore } from '../store/routeStore'

function renderInlineFormatting(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-100 text-[#0D3B82] font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

function FormattedReply({ content }) {
  const lines = content.split('\n')
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} className="h-1" />
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-bold text-slate-950 pt-1">
              {renderInlineFormatting(trimmed.slice(4))}
            </h4>
          )
        }
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#155EEF] mt-1.5 shrink-0" />
              <div>{renderInlineFormatting(trimmed.slice(2))}</div>
            </div>
          )
        }
        return <p key={idx}>{renderInlineFormatting(trimmed)}</p>
      })}
    </div>
  )
}

export default function AIAssistant() {
  const navigate = useNavigate()
  const { setOrigin, setDestination, setMode, setScenario } = useRouteStore()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        '### Logistics Decision Assistant Online\nI am connected to the live **Route Intelligence**, **Risk Forecasting**, and **Regional Accessibility** services across all 8 North Eastern states.\nAsk me for safe routes, monsoon detours, low-accessibility districts, or high-risk corridors.',
      sources: ['Corridor Router', 'Risk Forecasting', 'Accessibility Index'],
      cards: [],
    },
  ])

  const endRef = useRef(null)

  const { data: sugData } = useQuery({
    queryKey: ['assistant-suggestions'],
    queryFn: () => assistantService.getSuggestions(),
  })
  const suggestions = (sugData?.suggestions || []).filter(
    (s) => !s.toLowerCase().includes('ai/ml models')
  )

  const chatMutation = useMutation({
    mutationFn: (text) => assistantService.chat(text, messages.slice(-6)),
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          intent: res.intent,
          confidence: res.confidence,
          sources: res.sources || [],
          cards: res.cards || [],
        },
      ])
    },
    onError: (err) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Unable to reach the intelligence service: ${err.message}`,
          cards: [],
          sources: [],
        },
      ])
    },
  })

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, chatMutation.isPending])

  const sendMessage = (text) => {
    const clean = text.trim()
    if (!clean || chatMutation.isPending) return
    setMessages((prev) => [...prev, { role: 'user', content: clean }])
    setInput('')
    chatMutation.mutate(clean)
  }

  const openRouteFromCard = (card) => {
    setOrigin(card.origin_id)
    setDestination(card.destination_id)
    if (card.mode) setMode(card.mode)
    if (card.scenario) setScenario(card.scenario)
    navigate('/routes')
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-[calc(100vh-8.5rem)] animate-slide-up">
      {/* Left sidebar: Prompt suggestions */}
      <div className="glass-card p-4 flex flex-col justify-between space-y-4 overflow-y-auto">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-100 text-[#155EEF]">
              <Sparkles size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-950">Quick Queries</h3>
              <p className="text-[11px] text-slate-500">Live corridor & district lookup</p>
            </div>
          </div>

          <div className="space-y-2">
            {suggestions.map((q) => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-xs text-slate-800 transition-all leading-relaxed"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-[11px] text-slate-600 space-y-1">
          <p className="font-bold text-[#0D3B82]">Live Decision Support</p>
          <p>
            Responses are computed directly from active disruption alerts, corridor risk scores, and regional telemetry.
          </p>
        </div>
      </div>

      {/* Main chat workspace */}
      <div className="glass-card lg:col-span-3 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={clsx(
                'flex gap-3 chat-bubble',
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              )}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-[#155EEF] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <Bot size={16} className="text-white" />
                </div>
              )}

              <div
                className={clsx(
                  'max-w-2xl rounded-2xl p-4 space-y-3',
                  msg.role === 'user'
                    ? 'bg-[#155EEF] text-white text-xs shadow-sm'
                    : 'bg-slate-50 border border-slate-200'
                )}
              >
                {msg.role === 'user' ? (
                  <p className="leading-relaxed">{msg.content}</p>
                ) : (
                  <>
                    <FormattedReply content={msg.content} />

                    {msg.cards?.map((card, cIdx) => {
                      if (card.type === 'route') {
                        const hrs = Math.floor(card.primary.eta_min / 60)
                        const mins = Math.round(card.primary.eta_min % 60)
                        return (
                          <div key={cIdx} className="p-3 rounded-xl bg-white border border-blue-200 flex items-center justify-between gap-3 flex-wrap shadow-sm">
                            <div className="text-xs">
                              <p className="font-bold text-slate-950 flex items-center gap-1">
                                <Navigation size={12} className="text-[#155EEF]" /> {card.primary.waypoints.join(' → ')}
                              </p>
                              <p className="text-slate-600 mt-0.5">
                                {card.primary.distance_km} km · {hrs}h {mins}m · Risk {card.primary.risk_score}/100 · {card.alternatives_count} backup(s)
                              </p>
                            </div>
                            <button onClick={() => openRouteFromCard(card)} className="btn-primary text-[11px] py-1.5 px-3">
                              Open in Optimizer <ArrowRight size={12} />
                            </button>
                          </div>
                        )
                      }
                      if (card.type === 'accessibility') {
                        return (
                          <div key={cIdx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 shadow-sm">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-950 flex items-center gap-1">
                                <Compass size={12} className="text-amber-600" /> Priority Low-Accessibility Districts
                              </span>
                              <button onClick={() => navigate('/accessibility')} className="text-[#155EEF] font-semibold hover:underline text-[11px]">
                                Simulate Upgrades →
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                              {card.districts.map((d) => (
                                <div key={d.district} className="flex justify-between bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                                  <span className="text-slate-800">{d.district} ({d.state})</span>
                                  <span className="font-bold text-red-600">{d.score}/100</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      }
                      if (card.type === 'risk_corridors') {
                        return (
                          <div key={cIdx} className="p-3 rounded-xl bg-white border border-red-200 space-y-1.5 text-[11px] shadow-sm">
                            <p className="font-bold text-red-700 flex items-center gap-1">
                              <AlertTriangle size={12} /> Highest-Risk Corridors
                            </p>
                            {card.corridors.slice(0, 4).map((r) => (
                              <div key={r.corridor} className="flex justify-between bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                                <span className="text-slate-800 font-medium">{r.corridor} ({r.highway})</span>
                                <span className="font-mono font-semibold text-amber-700">Risk {r.risk_score} · +{r.delay_min}m</span>
                              </div>
                            ))}
                          </div>
                        )
                      }
                      return null
                    })}

                    {msg.sources?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200">
                        {msg.sources.map((src) => (
                          <span key={src} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-medium text-slate-600">
                            {src}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                  <User size={15} className="text-slate-700" />
                </div>
              )}
            </div>
          ))}

          {chatMutation.isPending && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#155EEF] flex items-center justify-center">
                <Bot size={16} className="text-white animate-pulse" />
              </div>
              <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Analyzing live routes, risks & accessibility telemetry...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage(input)
          }}
          className="p-4 border-t border-slate-200 bg-slate-50 flex items-center gap-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about safest routes, monsoon detours, low-accessibility districts, or active disruptions..."
            className="input-field py-2.5 text-xs flex-1"
          />
          <button type="submit" disabled={chatMutation.isPending || !input.trim()} className="btn-primary py-2.5 px-4 text-xs">
            <Send size={14} /> Ask Advisor
          </button>
        </form>
      </div>
    </div>
  )
}

import React from 'react'
import { Check } from 'lucide-react'
import { SPEED_PRESETS, SLEEP_TIMER_OPTIONS } from '../constants'
import type { NeuralVoiceOption } from '../types'

interface TheaterOptionDrawerProps {
  panel: 'none' | 'voice' | 'speed' | 'timer'
  voices: NeuralVoiceOption[]
  effectiveVoice: string
  effectiveSpeed: number
  onPickVoice: (voiceId: string) => void
  onPickSpeed: (speed: number) => void
  onPickTimer: (mins: number) => void
}

export const TheaterOptionDrawer: React.FC<TheaterOptionDrawerProps> = ({
  panel, voices, effectiveVoice, effectiveSpeed, onPickVoice, onPickSpeed, onPickTimer,
}) => {
  if (panel === 'none') return null
  return (
    <div className="relative z-20 border-t border-white/10 bg-[#12141e]/95 backdrop-blur-xl px-4 sm:px-6 py-3.5 max-h-56 overflow-y-auto shrink-0 animate-in fade-in-0 slide-in-from-bottom-2">
      <div className="max-w-3xl mx-auto">
        {panel === 'voice' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {voices.map((v) => {
              const active = v.id === effectiveVoice
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onPickVoice(v.id)}
                  className={`text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between transition-all active:scale-[0.98] ${
                    active
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100 shadow-[0_0_16px_-4px_rgba(245,158,11,0.35)]'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-medium truncate">{v.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{v.badge || v.description}</div>
                  </div>
                  {active && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                </button>
              )
            })}
          </div>
        )}
        {panel === 'speed' && (
          <div className="flex flex-wrap gap-2 justify-center">
            {SPEED_PRESETS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onPickSpeed(spd)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all active:scale-95 ${
                  Math.abs(effectiveSpeed - spd) < 0.05
                    ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/30'
                    : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        )}
        {panel === 'timer' && (
          <div className="flex flex-wrap gap-2 justify-center">
            {SLEEP_TIMER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPickTimer(opt.mins)}
                className="px-3.5 py-2 rounded-xl text-xs bg-white/[0.06] text-slate-200 hover:bg-amber-400 hover:text-slate-950 transition-all active:scale-95"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

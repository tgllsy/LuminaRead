import React, { useState, useEffect, useRef } from 'react'
import {
  Play, Pause, SkipBack, SkipForward, RotateCcw, RotateCw,
  Mic, Gauge, Moon, ChevronDown, BookOpen, X, Check, Loader2,
} from 'lucide-react'
import { useTtsStore } from '../../../stores/ttsStore'
import { DEFAULT_VOICES, DEFAULT_THEATER_PARAGRAPHS, SPEED_PRESETS, SLEEP_TIMER_OPTIONS } from '../constants'
import { KtvSentenceHighlight } from '../../../shared/ui/KtvSentenceHighlight'
import { findSentenceRangeInText } from '../helpers'
import type { NeuralVoiceOption } from '../types'
import type { BookSummary } from '../../../shared/types'

export interface BlackGoldTheaterModalProps {
  isOpen: boolean
  onClose: () => void
  onExitListening?: () => void
  onOpenReader?: (bookId: string) => void
  onLocateOriginalText?: () => void
  books?: BookSummary[]
  bookId?: string
  bookTitle?: string
  bookAuthor?: string
  coverUrl?: string
  coverColor?: string
  chapterTitle?: string
  paragraphs?: string[]
  currentParagraphIndex?: number
  onSelectParagraph?: (index: number) => void
  isPlaying?: boolean
  isLoading?: boolean
  onTogglePlayPause?: () => void
  onStepPrev?: () => void
  onStepNext?: () => void
  onSeekBySeconds?: (deltaSec: number) => void
  voices?: NeuralVoiceOption[]
  activeVoice?: string
  onSelectVoice?: (voiceId: string) => void
  speed?: number
  onSelectSpeed?: (speed: number) => void
  sleepRemainingText?: string
  onSelectSleepTimer?: (minutes: number) => void
}

export const BlackGoldTheaterModal: React.FC<BlackGoldTheaterModalProps> = ({
  isOpen, onClose, onExitListening, onOpenReader, onLocateOriginalText, books = [],
  bookId: propBookId, bookTitle: propBookTitle, bookAuthor: propBookAuthor,
  coverUrl: propCoverUrl, coverColor: propCoverColor, chapterTitle: propChapterTitle,
  paragraphs: propParagraphs, currentParagraphIndex: propCurrentParaIdx,
  onSelectParagraph, isPlaying: propIsPlaying, isLoading = false,
  onTogglePlayPause: propTogglePlayPause, onStepPrev, onStepNext, onSeekBySeconds,
  voices: propVoices, activeVoice: propActiveVoice, onSelectVoice,
  speed: propSpeed, onSelectSpeed, sleepRemainingText, onSelectSleepTimer,
}) => {
  const audioStatus = useTtsStore((s) => s.audioStatus)
  const checkpoint = useTtsStore((s) => s.checkpoint)
  const triggerTogglePlayPause = useTtsStore((s) => s.triggerTogglePlayPause)
  const activeSentence = useTtsStore((s) => s.activeSentence)
  const storeParaIdx = useTtsStore((s) => s.activePara ?? audioStatus.paragraphIndex ?? 0)
  const currentParaIdx = propCurrentParaIdx ?? storeParaIdx

  const [panel, setPanel] = useState<'none' | 'voice' | 'speed' | 'timer'>('none')
  const [localSpeed, setLocalSpeed] = useState(1.0)
  const [localVoice, setLocalVoice] = useState(DEFAULT_VOICES[0].id)
  const activeParaRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { panel !== 'none' ? setPanel('none') : onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, panel, onClose])
  useEffect(() => { activeParaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [currentParaIdx, isOpen])

  if (!isOpen) return null

  const targetBookId = propBookId || audioStatus.bookId || checkpoint?.bookId
  const currentBook = books.find((b) => b.id === targetBookId)
  const title = propBookTitle || audioStatus.bookTitle || checkpoint?.bookTitle || currentBook?.title || '阅境伴读'
  const author = propBookAuthor || currentBook?.author || ''
  const chapterTitle = propChapterTitle || audioStatus.chapterTitle || checkpoint?.chapterTitle || '正文章节'
  const isPlaying = propIsPlaying ?? audioStatus.playing
  const coverUrl = propCoverUrl || currentBook?.cover_url
  const coverColor = propCoverColor || currentBook?.cover_color || '#1e293b'
  const voices = propVoices?.length ? propVoices : DEFAULT_VOICES
  const effectiveVoice = propActiveVoice || localVoice
  const effectiveSpeed = propSpeed ?? localSpeed
  const activeVoiceLabel = voices.find((v) => v.id === effectiveVoice)?.shortName || '音色'
  const paragraphs = propParagraphs?.length ? propParagraphs : DEFAULT_THEATER_PARAGRAPHS
  const totalParas = paragraphs.length
  const progressPct = Math.round(((currentParaIdx + 1) / Math.max(1, totalParas)) * 100)

  const handleTogglePlay = () => {
    if (propTogglePlayPause) propTogglePlayPause()
    else triggerTogglePlayPause()
  }

  return (
    <div className="fixed inset-0 z-[140] flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 sm:px-6 h-14 border-b border-slate-800/80 shrink-0">
        <button type="button" onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-slate-800 text-slate-300" title="最小化">
          <ChevronDown className="w-5 h-5" />
        </button>
        <div className="min-w-0 text-center px-3">
          <div className="text-sm font-semibold truncate">{title}</div>
          <div className="text-xs text-slate-400 truncate">{chapterTitle}</div>
        </div>
        <div className="flex items-center gap-1.5">
          {(onLocateOriginalText || (onOpenReader && targetBookId)) && (
            <button
              type="button"
              onClick={() => (onLocateOriginalText ? onLocateOriginalText() : targetBookId && onOpenReader?.(targetBookId))}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">看原文</span>
            </button>
          )}
          {onExitListening && (
            <button type="button" onClick={onExitListening} className="p-2 rounded-full hover:bg-slate-800 text-slate-400 hover:text-rose-400" title="停止听书">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Stage: Cover + Karaoke Transcript */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row max-w-5xl w-full mx-auto overflow-hidden">
        <div className="flex md:flex-col items-center justify-center gap-4 px-6 py-4 md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-800/60">
          <div
            className="w-16 h-22 md:w-44 md:h-60 rounded-xl shadow-2xl overflow-hidden flex items-center justify-center border border-slate-700/60 shrink-0"
            style={{ backgroundColor: coverColor }}
          >
            {coverUrl ? (
              <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs md:text-base font-serif text-white/90 text-center px-2 line-clamp-3">{title}</span>
            )}
          </div>
          <div className="min-w-0 md:text-center">
            <div className="text-sm md:text-base font-semibold text-white truncate">{title}</div>
            {author && <div className="text-xs text-slate-400 truncate mt-0.5">{author}</div>}
            <div className="text-[11px] text-amber-400/90 mt-1">{activeVoiceLabel} · {effectiveSpeed}x</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-4">
          {paragraphs.map((para, idx) => {
            const isActive = idx === currentParaIdx
            const range = isActive && activeSentence ? findSentenceRangeInText(para, activeSentence) : null
            return (
              <button
                key={idx}
                ref={isActive ? activeParaRef : null}
                type="button"
                onClick={() => onSelectParagraph?.(idx)}
                className={`block w-full text-left leading-relaxed transition-all rounded-xl px-3.5 py-2.5 ${
                  isActive ? 'bg-amber-500/10 text-amber-50 text-base sm:text-lg font-medium ring-1 ring-amber-400/30' : 'text-slate-400 hover:text-slate-200 text-sm sm:text-base'
                }`}
              >
                {isActive && range ? (
                  <>
                    <span>{para.slice(0, range.start)}</span>
                    <KtvSentenceHighlight sentenceText={para.slice(range.start, range.end)} />
                    <span>{para.slice(range.end)}</span>
                  </>
                ) : (
                  para
                )}
              </button>
            )
          })}
        </div>
      </div>

      {panel !== 'none' && (
        <div className="border-t border-slate-800 bg-slate-900/95 px-4 sm:px-6 py-3 max-h-56 overflow-y-auto shrink-0">
          <div className="max-w-3xl mx-auto">
            {panel === 'voice' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {voices.map((v) => {
                  const active = v.id === effectiveVoice
                  return (
                    <button key={v.id} type="button" onClick={() => { setLocalVoice(v.id); onSelectVoice?.(v.id); setPanel('none') }}
                      className={`text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${active ? 'border-amber-400 bg-amber-500/15 text-amber-100' : 'border-slate-800 bg-slate-800/60 text-slate-300 hover:bg-slate-800'}`}>
                      <div className="min-w-0 pr-2"><div className="font-medium truncate">{v.name}</div><div className="text-[11px] text-slate-400 truncate">{v.badge || v.description}</div></div>
                      {active && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                    </button>
                  )
                })}
              </div>
            )}
            {panel === 'speed' && (
              <div className="flex flex-wrap gap-2 justify-center">
                {SPEED_PRESETS.map((spd) => (
                  <button key={spd} type="button" onClick={() => { setLocalSpeed(spd); onSelectSpeed?.(spd); setPanel('none') }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-mono ${Math.abs(effectiveSpeed - spd) < 0.05 ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}>{spd}x</button>
                ))}
              </div>
            )}
            {panel === 'timer' && (
              <div className="flex flex-wrap gap-2 justify-center">
                {SLEEP_TIMER_OPTIONS.map((opt) => (
                  <button key={opt.id} type="button" onClick={() => { onSelectSleepTimer?.(opt.mins); setPanel('none') }}
                    className="px-3.5 py-2 rounded-xl text-xs bg-slate-800 text-slate-200 hover:bg-amber-500 hover:text-slate-950">{opt.label}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transport Footer */}
      <footer className="border-t border-slate-800/90 bg-slate-950/95 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
            <span>{currentParaIdx + 1}/{totalParas}</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, totalParas - 1)}
              value={Math.min(currentParaIdx, Math.max(0, totalParas - 1))}
              onChange={(e) => onSelectParagraph?.(Number(e.target.value))}
              className="flex-1 accent-amber-400 h-1.5 cursor-pointer"
            />
            <span>{progressPct}%</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setPanel(panel === 'voice' ? 'none' : 'voice')} className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 flex items-center gap-1">
                <Mic className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline max-w-[96px] truncate">{activeVoiceLabel}</span>
              </button>
              <button type="button" onClick={() => setPanel(panel === 'speed' ? 'none' : 'speed')} className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 flex items-center gap-1 font-mono">
                <Gauge className="w-3.5 h-3.5 text-amber-400" />
                <span>{effectiveSpeed}x</span>
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {onSeekBySeconds && (
                <button type="button" onClick={() => onSeekBySeconds(-15)} className="p-2 rounded-full hover:bg-slate-800 text-slate-300" title="后退 15 秒">
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button type="button" onClick={onStepPrev} className="p-2 rounded-full hover:bg-slate-800 text-slate-200" title="上一段">
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="w-12 h-12 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 flex items-center justify-center shadow-lg"
                title={isPlaying ? '暂停' : '播放'}
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <button type="button" onClick={onStepNext} className="p-2 rounded-full hover:bg-slate-800 text-slate-200" title="下一段">
                <SkipForward className="w-5 h-5" />
              </button>
              {onSeekBySeconds && (
                <button type="button" onClick={() => onSeekBySeconds(15)} className="p-2 rounded-full hover:bg-slate-800 text-slate-300" title="前进 15 秒">
                  <RotateCw className="w-4 h-4" />
                </button>
              )}
            </div>

            <button type="button" onClick={() => setPanel(panel === 'timer' ? 'none' : 'timer')} className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 flex items-center gap-1">
              <Moon className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">{sleepRemainingText || '定时'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}

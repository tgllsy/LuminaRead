import React, { useState, useEffect, useRef } from 'react'
import {
  Play, Pause, SkipBack, SkipForward, RotateCcw, RotateCw,
  Mic, Gauge, Moon, ChevronDown, BookOpen, X, Loader2,
} from 'lucide-react'
import { useTtsStore } from '../../../stores/ttsStore'
import { DEFAULT_VOICES, DEFAULT_THEATER_PARAGRAPHS } from '../constants'
import { KtvSentenceHighlight } from '../../../shared/ui/KtvSentenceHighlight'
import { TheaterOptionDrawer } from './TheaterOptionDrawer'
import { findSentenceRangeInText } from '../helpers'
import type { BlackGoldTheaterModalProps } from '../types'

export type { BlackGoldTheaterModalProps }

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
  const [dragY, setDragY] = useState(0)
  const dragStartY = useRef<number | null>(null)
  const transcriptRef = useRef<HTMLDivElement | null>(null)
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
  const scrubPct = totalParas > 1 ? Math.round((Math.min(currentParaIdx, totalParas - 1) / (totalParas - 1)) * 100) : 100

  const handleTogglePlay = () => { propTogglePlayPause ? propTogglePlayPause() : triggerTogglePlayPause() }
  const handleTouchStart = (e: React.TouchEvent) => {
    const insideScroll = transcriptRef.current?.contains(e.target as Node)
    if (insideScroll && (transcriptRef.current?.scrollTop ?? 0) > 4) { dragStartY.current = null; return }
    dragStartY.current = e.touches[0]?.clientY ?? null
  }
  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return
    const dy = (e.touches[0]?.clientY ?? 0) - dragStartY.current
    if (dy > 0) setDragY(Math.min(dy * 0.72, 220))
  }
  const handleTouchEnd = () => {
    if (dragY > 56) onClose()
    setDragY(0)
    dragStartY.current = null
  }

  return (
    <div
      data-theme="dark"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
        opacity: dragY > 0 ? Math.max(0.55, 1 - dragY / 360) : undefined,
      }}
      className={`fixed inset-0 z-[140] flex flex-col bg-[#0c0d14] text-slate-100 select-none overflow-hidden animate-in fade-in-0 ${
        dragY === 0 ? 'transition-transform duration-300 ease-[cubic-bezier(.32,.72,0,1)]' : ''
      }`}
    >
      {/* Dynamic Ambient Radial Aura */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-45 blur-3xl transition-colors duration-700"
        style={{ background: `radial-gradient(ellipse 75% 65% at 50% 0%, ${coverColor}, rgba(245,158,11,0.16) 55%, transparent 82%)` }}
      />
      <div className="md:hidden flex justify-center pt-2 shrink-0 relative z-10"><span className="w-9 h-1 rounded-full bg-white/20" /></div>

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-6 h-14 border-b border-white/[0.07] shrink-0">
        <button type="button" onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-300" title="最小化">
          <ChevronDown className="w-5 h-5" />
        </button>
        <div className="min-w-0 text-center px-3">
          <div className="text-sm font-semibold truncate tracking-wide">{title}</div>
          <div className="text-xs text-amber-200/65 truncate">{chapterTitle}</div>
        </div>
        <div className="flex items-center gap-1.5">
          {(onLocateOriginalText || (onOpenReader && targetBookId)) && (
            <button
              type="button"
              onClick={() => (onLocateOriginalText ? onLocateOriginalText() : targetBookId && onOpenReader?.(targetBookId))}
              className="px-2.5 py-1.5 rounded-xl text-xs bg-white/[0.08] hover:bg-white/[0.14] active:scale-95 transition-all text-amber-100 border border-white/10 flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">看原文</span>
            </button>
          )}
          {onExitListening && (
            <button type="button" onClick={onExitListening} className="p-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-400 hover:text-rose-400" title="停止听书">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Stage: Cover + Karaoke Transcript */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col md:flex-row max-w-5xl w-full mx-auto overflow-hidden">
        <div className="flex md:flex-col items-center justify-center gap-4 px-6 py-4 md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-white/[0.06]">
          <div className="relative shrink-0">
            <div
              className={`pointer-events-none absolute -inset-4 rounded-2xl blur-2xl transition-opacity duration-500 ${isPlaying ? 'animate-aura-breathe opacity-75' : 'opacity-30'}`}
              style={{ background: `radial-gradient(circle, ${coverColor} 0%, rgba(245,158,11,0.35) 65%, transparent 100%)` }}
            />
            <div
              className={`relative w-16 h-22 md:w-44 md:h-60 rounded-xl overflow-hidden flex items-center justify-center ring-1 ring-white/20 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.85)] transition-transform duration-500 ease-[cubic-bezier(.32,.72,0,1)] ${isPlaying ? 'md:scale-[1.02]' : ''}`}
              style={{ backgroundColor: coverColor }}
            >
              {coverUrl ? (
                <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs md:text-base font-serif text-white/90 text-center px-2 line-clamp-3">{title}</span>
              )}
              <div className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/40 via-white/15 to-transparent" />
              <div className="pointer-events-none absolute inset-0 rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]" />
            </div>
          </div>
          <div className="min-w-0 md:text-center">
            <div className="text-sm md:text-base font-semibold text-white truncate">{title}</div>
            {author && <div className="text-xs text-slate-400 truncate mt-0.5">{author}</div>}
            <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300/90 mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/10 border border-amber-400/20">
              {isPlaying && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />}
              <span>{activeVoiceLabel} · {effectiveSpeed}x</span>
            </div>
          </div>
        </div>

        <div ref={transcriptRef} className="flex-1 overflow-y-auto px-5 sm:px-8 py-8 space-y-3.5 theater-transcript-mask">
          {paragraphs.map((para, idx) => {
            const isActive = idx === currentParaIdx
            const range = isActive && activeSentence ? findSentenceRangeInText(para, activeSentence) : null
            return (
              <button
                key={idx}
                ref={isActive ? activeParaRef : null}
                type="button"
                onClick={() => onSelectParagraph?.(idx)}
                className={`relative block w-full text-left leading-relaxed transition-all duration-300 ease-[cubic-bezier(.32,.72,0,1)] rounded-2xl px-4 py-3 ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500/14 via-amber-400/8 to-transparent text-amber-50 text-base sm:text-lg font-medium ring-1 ring-amber-400/30 shadow-[0_8px_28px_-8px_rgba(245,158,11,0.25)]'
                    : 'text-slate-400/85 hover:text-slate-200 hover:bg-white/[0.03] text-sm sm:text-base'
                }`}
              >
                {isActive && <span className="absolute left-1 top-3 bottom-3 w-0.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />}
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

      <TheaterOptionDrawer
        panel={panel}
        voices={voices}
        effectiveVoice={effectiveVoice}
        effectiveSpeed={effectiveSpeed}
        onPickVoice={(id) => { setLocalVoice(id); onSelectVoice?.(id); setPanel('none') }}
        onPickSpeed={(spd) => { setLocalSpeed(spd); onSelectSpeed?.(spd); setPanel('none') }}
        onPickTimer={(mins) => { onSelectSleepTimer?.(mins); setPanel('none') }}
      />

      {/* Transport Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#0b0c13]/92 backdrop-blur-xl px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
            <span>{currentParaIdx + 1}/{totalParas}</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, totalParas - 1)}
              value={Math.min(currentParaIdx, Math.max(0, totalParas - 1))}
              onChange={(e) => onSelectParagraph?.(Number(e.target.value))}
              className="flex-1 lumina-range"
              style={{
                '--range-accent': '#f59e0b',
                background: `linear-gradient(to right, #f59e0b ${scrubPct}%, rgba(148,163,184,0.22) ${scrubPct}%)`,
              } as React.CSSProperties}
            />
            <span className="text-amber-300/90">{progressPct}%</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setPanel(panel === 'voice' ? 'none' : 'voice')} className={`px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1 transition-all active:scale-95 ${panel === 'voice' ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40' : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'}`}>
                <Mic className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline max-w-[96px] truncate">{activeVoiceLabel}</span>
              </button>
              <button type="button" onClick={() => setPanel(panel === 'speed' ? 'none' : 'speed')} className={`px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1 font-mono transition-all active:scale-95 ${panel === 'speed' ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40' : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'}`}>
                <Gauge className="w-3.5 h-3.5 text-amber-400" />
                <span>{effectiveSpeed}x</span>
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {onSeekBySeconds && (
                <button type="button" onClick={() => onSeekBySeconds(-15)} className="p-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-300" title="后退 15 秒">
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button type="button" onClick={onStepPrev} className="p-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-200" title="上一段">
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-[0_0_28px_-4px_rgba(251,191,36,0.6)] hover:brightness-105 hover:scale-105 active:scale-95 transition-all"
                title={isPlaying ? '暂停' : '播放'}
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <button type="button" onClick={onStepNext} className="p-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-200" title="下一段">
                <SkipForward className="w-5 h-5" />
              </button>
              {onSeekBySeconds && (
                <button type="button" onClick={() => onSeekBySeconds(15)} className="p-2 rounded-full hover:bg-white/10 active:scale-90 transition-all text-slate-300" title="前进 15 秒">
                  <RotateCw className="w-4 h-4" />
                </button>
              )}
            </div>

            <button type="button" onClick={() => setPanel(panel === 'timer' ? 'none' : 'timer')} className={`px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1 transition-all active:scale-95 ${panel === 'timer' ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40' : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'}`}>
              <Moon className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">{sleepRemainingText || '定时'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}

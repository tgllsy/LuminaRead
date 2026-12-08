import React, { useCallback } from 'react'
import type { AmbientAndTTSBarProps, SleepTimerMode } from '../types'
import { stepChapterSeconds } from '../helpers'
import { useTtsController } from '../hooks/useTtsController'
import { BlackGoldTheaterModal } from './BlackGoldTheaterModal'
import { useTtsStore } from '../../../stores/ttsStore'

export const AmbientAndTTSBar: React.FC<AmbientAndTTSBarProps> = (props) => {
  const {
    isOpen, onClose, bookId = '', bookTitle = '阅境在读书籍',
    bookAuthor = '阅境伴读', chapterTitle = '', coverUrl = '', coverColor = '#2b593f',
    paragraphs, chapterIndex = 0, activeParagraphIndex, getVisibleParagraphIndex,
  } = props
  const ctrl = useTtsController(props)

  const currentParaIdx = activeParagraphIndex !== null ? activeParagraphIndex : (getVisibleParagraphIndex ? getVisibleParagraphIndex() : 0)

  const handleSeekBySeconds = useCallback((deltaSec: number) => {
    const target = stepChapterSeconds(paragraphs, currentParaIdx, ctrl.currentTimeSec, ctrl.durationSec, deltaSec, ctrl.ttsRate)
    ctrl.getOrCreateAudio()
    ctrl.speakParagraphAtIndex(target.targetParagraphIndex, undefined, target.seekSecInParagraph)
  }, [paragraphs, currentParaIdx, ctrl])

  const handleLocateOriginalText = useCallback(() => {
    props.onSelectChapter?.(chapterIndex, currentParaIdx)
    onClose()
  }, [props.onSelectChapter, chapterIndex, currentParaIdx, onClose])

  const handleExitListening = useCallback(() => {
    ctrl.stopTTS()
    props.onActiveParagraphChange(null)
    useTtsStore.getState().setListeningCapsuleDismissed(true)
    useTtsStore.getState().setAudioStatus({ active: false, playing: false, paused: false, loading: false, ambientActive: false })
    onClose()
  }, [ctrl, props.onActiveParagraphChange, onClose])

  if (!isOpen) return null

  return (
    <BlackGoldTheaterModal
      isOpen={isOpen}
      onClose={onClose}
      onExitListening={handleExitListening}
      onLocateOriginalText={handleLocateOriginalText}
      bookId={bookId}
      bookTitle={bookTitle}
      bookAuthor={bookAuthor}
      coverUrl={coverUrl}
      coverColor={coverColor}
      chapterTitle={chapterTitle}
      paragraphs={paragraphs}
      currentParagraphIndex={currentParaIdx}
      onSelectParagraph={(idx) => { ctrl.getOrCreateAudio(); ctrl.speakParagraphAtIndex(idx) }}
      isPlaying={ctrl.ttsPlaying}
      isLoading={ctrl.ttsLoading}
      onTogglePlayPause={ctrl.togglePlayPause}
      onStepPrev={ctrl.stepPrevParagraph}
      onStepNext={ctrl.stepNextParagraph}
      onSeekBySeconds={handleSeekBySeconds}
      activeVoice={ctrl.selectedVoice}
      voices={ctrl.voices}
      onSelectVoice={(vId) => {
        ctrl.setSelectedVoice(vId)
        if (ctrl.ttsPlaying || ctrl.ttsPaused) ctrl.speakParagraphAtIndex(currentParaIdx, vId)
      }}
      speed={ctrl.ttsRate}
      onSelectSpeed={ctrl.setTtsRate}
      sleepRemainingText={ctrl.sleepRemainingSec > 0 ? `${Math.ceil(ctrl.sleepRemainingSec / 60)} 分钟` : ctrl.sleepMode === 'chapter_end' ? '播完本章' : '定时'}
      onSelectSleepTimer={(mins) => ctrl.handleSelectSleepMode(mins === 0 ? 'off' : mins < 0 ? 'chapter_end' : (String(mins) as SleepTimerMode))}
    />
  )
}

export default AmbientAndTTSBar

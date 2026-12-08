import React, { useCallback, useEffect, useState } from 'react'
import type {
  BookSummary, BookChapter, ReaderTypography, SelectionState,
  FootnoteModalState, CopilotModalState, LightboxImageState,
  PlayParagraphRequest, TtsAudioStatus, TtsCheckpoint, HighlightItem,
} from '../types'
import { TypographyPanel, SelectionPopover, type WeReadBottomTab } from '../../reader-controls'
import { AmbientAndTTSBar } from '../../audio-tts'

const AICopilotModal = React.lazy(() => import('../../copilot').then((m) => ({ default: m.AICopilotModal })))
const FootnotePreviewModal = React.lazy(() => import('./FootnotePreviewModal').then((m) => ({ default: m.FootnotePreviewModal })))
const ImageLightboxModal = React.lazy(() => import('./ImageLightboxModal').then((m) => ({ default: m.ImageLightboxModal })))

interface ReaderModalsLayerProps {
  isHidden: boolean
  typography: ReaderTypography
  setTypography: React.Dispatch<React.SetStateAction<ReaderTypography>>
  showTypography: boolean
  setShowTypography: (v: boolean) => void
  activeBottomTab: WeReadBottomTab
  setActiveBottomTab: (tab: WeReadBottomTab) => void
  immersiveHudVisible: boolean
  setImmersiveHudVisible: (v: boolean) => void
  book: BookSummary
  chapters: BookChapter[]
  currentChapter: BookChapter
  chapterIndex: number
  progressPercent: number
  paragraphs: string[]
  showAmbientTTS: boolean
  setShowAmbientTTS: (v: boolean) => void
  ttsAudioStatus: TtsAudioStatus
  setTtsAudioStatus: (status: TtsAudioStatus) => void
  ttsActivePara: number | null
  setTtsActivePara: (idx: number | null) => void
  resumeTtsNonce?: number
  toggleTtsPlayPauseNonce?: number
  playParagraphRequest: PlayParagraphRequest | null
  onGlobalTtsStatusChange?: (status: TtsAudioStatus) => void
  onGlobalCheckpointSaved?: (cp: TtsCheckpoint) => void
  getCurrentVisibleParagraphIndex: () => number
  selectionState: SelectionState | null
  setSelectionState: (state: SelectionState | null) => void
  copilotModal: CopilotModalState
  setCopilotModal: React.Dispatch<React.SetStateAction<CopilotModalState>>
  footnoteModal: FootnoteModalState | null
  setFootnoteModal: (state: FootnoteModalState | null) => void
  lightboxImage: LightboxImageState | null
  setLightboxImage: React.Dispatch<React.SetStateAction<LightboxImageState | null>>
  totalPdfPages: number
  onSelectChapter: (nextIdx: number, targetParaIdx?: number) => void
  onOpenDrawerTab: (tab: 'toc' | 'notes') => void
  onOpenSearchDrawer: (kw: string) => void
  onCreateOrUpdateHighlight: (payload: { color: HighlightItem['color']; style_type: HighlightItem['style_type']; note: string }) => void
  onDeleteHighlight: (hlId: string) => void
  onSaveInsightAsNote: (text: string, noteContent: string) => Promise<void>
  onJumpToFootnoteTarget: (chIdx: number, pIdx: number) => void
  onJumpToBibliography: (bibChIdx: number) => void
  onStartTtsAtParagraph: (chIdx: number, pIdx: number) => void
}

export const ReaderModalsLayer: React.FC<ReaderModalsLayerProps> = (props) => {
  const {
    isHidden, typography, setTypography, showTypography, setShowTypography,
    activeBottomTab, setActiveBottomTab, immersiveHudVisible, setImmersiveHudVisible,
    book, chapters, currentChapter, chapterIndex, progressPercent, paragraphs,
    showAmbientTTS, setShowAmbientTTS, ttsAudioStatus, setTtsAudioStatus,
    ttsActivePara, setTtsActivePara, resumeTtsNonce, toggleTtsPlayPauseNonce,
    playParagraphRequest, onGlobalTtsStatusChange, onGlobalCheckpointSaved,
    getCurrentVisibleParagraphIndex, selectionState, setSelectionState,
    copilotModal, setCopilotModal, footnoteModal, setFootnoteModal,
    lightboxImage, setLightboxImage, totalPdfPages, onSelectChapter, onOpenDrawerTab,
    onOpenSearchDrawer, onCreateOrUpdateHighlight, onDeleteHighlight, onSaveInsightAsNote,
    onJumpToFootnoteTarget, onJumpToBibliography, onStartTtsAtParagraph,
  } = props

  const [copilotMounted, setCopilotMounted] = useState(copilotModal.isOpen)
  useEffect(() => { if (copilotModal.isOpen) setCopilotMounted(true) }, [copilotModal.isOpen])

  const handleAudioStatusChange = useCallback((status: TtsAudioStatus) => {
    setTtsAudioStatus(status)
    onGlobalTtsStatusChange?.(status)
  }, [setTtsAudioStatus, onGlobalTtsStatusChange])

  return (
    <>
      <TypographyPanel
        isOpen={immersiveHudVisible || showTypography}
        onClose={() => { setShowTypography(false); setImmersiveHudVisible(false) }}
        settings={typography}
        onChange={(patch) => setTypography((prev) => ({ ...prev, ...patch }))}
        activeTab={activeBottomTab} onTabChange={setActiveBottomTab}
        chapterIndex={chapterIndex} totalChapters={chapters.length}
        chapterTitle={currentChapter.title} progressPercent={progressPercent}
        onSelectChapter={onSelectChapter}
        getChapterTitle={(idx) => chapters[idx]?.title || `第 ${idx + 1} 章`}
        bookId={book.id}
        onOpenToc={() => { onOpenDrawerTab('toc'); setImmersiveHudVisible(false); setShowTypography(false) }}
        onOpenNotesOrIdeas={() => { onOpenDrawerTab('notes'); setImmersiveHudVisible(false); setShowTypography(false) }}
        onOpenAI={() => { setCopilotModal({ isOpen: true, mode: 'spoiler_free_recap', text: '' }); setImmersiveHudVisible(false); setShowTypography(false) }}
        onOpenTTS={() => { setShowAmbientTTS(true); setImmersiveHudVisible(false); setShowTypography(false) }}
        isTtsActive={ttsAudioStatus.active || ttsActivePara !== null}
      />
      <AmbientAndTTSBar
        theme={typography.theme} bookId={book.id} bookTitle={book.title} bookAuthor={book.author}
        chapterTitle={currentChapter.title} coverUrl={book.cover_url} coverColor={book.cover_color}
        totalChapters={chapters.length} isOpen={!isHidden && showAmbientTTS}
        onOpen={() => setShowAmbientTTS(true)} onClose={() => setShowAmbientTTS(false)}
        onAudioStatusChange={handleAudioStatusChange} onCheckpointSaved={onGlobalCheckpointSaved}
        onSelectChapter={(chIdx, paraIdx) => onSelectChapter(chIdx, paraIdx)} resumeRequestNonce={resumeTtsNonce}
        togglePlayPauseNonce={toggleTtsPlayPauseNonce} playParagraphRequest={playParagraphRequest}
        onOpenToc={() => { setShowAmbientTTS(false); onOpenDrawerTab('toc') }}
        paragraphs={paragraphs} chapterIndex={chapterIndex} hasNextChapter={chapterIndex < chapters.length - 1}
        activeParagraphIndex={ttsActivePara} onActiveParagraphChange={setTtsActivePara}
        onNextChapter={() => onSelectChapter(chapterIndex + 1)} getVisibleParagraphIndex={getCurrentVisibleParagraphIndex}
      />
      {selectionState && (
        <SelectionPopover
          selectedText={selectionState.text} paragraphIndex={selectionState.paragraphIndex}
          existingHighlight={selectionState.existing} openNoteEditorInitially={selectionState.openNoteEditorInitially}
          anchorRect={selectionState.anchorRect} theme={typography.theme}
          onClose={() => { if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges(); setSelectionState(null) }}
          onCreateOrUpdateHighlight={onCreateOrUpdateHighlight} onDeleteHighlight={onDeleteHighlight}
          onAskAICopilot={(text, mode) => setCopilotModal({ isOpen: true, mode, text, paragraphIndex: selectionState.paragraphIndex })}
          onSearchInBook={(kw) => { onOpenSearchDrawer(kw); setSelectionState(null) }}
          onStartTTSFromParagraph={(p) => { onStartTtsAtParagraph(selectionState.chapterIndex ?? chapterIndex, p); setSelectionState(null) }}
        />
      )}
      <React.Suspense fallback={null}>
        {(copilotModal.isOpen || copilotMounted) && (
          <AICopilotModal
            isOpen={copilotModal.isOpen} onClose={() => setCopilotModal((p) => ({ ...p, isOpen: false }))}
            book={book} currentChapterIndex={chapterIndex} currentChapterTitle={currentChapter.title}
            chapterText={paragraphs.join('\n\n')} initialMode={copilotModal.mode} selectedText={copilotModal.text}
            paragraphIndex={copilotModal.paragraphIndex ?? 0} chapterExcerpt={paragraphs.slice(0, 4).join('\n').slice(0, 320)}
            theme={typography.theme} onSaveInsightAsNote={onSaveInsightAsNote}
            onJumpToCitation={(chIdx, pIdx) => { onSelectChapter(chIdx, pIdx); setCopilotModal((p) => ({ ...p, isOpen: false })) }}
          />
        )}
        {footnoteModal && (
          <FootnotePreviewModal
            footnoteModal={footnoteModal} typography={typography} currentChapterTitle={currentChapter.title}
            currentChapterIndex={chapterIndex} onClose={() => setFootnoteModal(null)}
            onJumpToTarget={onJumpToFootnoteTarget} onJumpToBibliography={onJumpToBibliography}
          />
        )}
        {lightboxImage && (
          <ImageLightboxModal
            lightboxImage={lightboxImage} totalPdfPages={totalPdfPages} bookId={book.id} bookTitle={book.title}
            onClose={() => setLightboxImage(null)}
            onSelectPage={(p) => setLightboxImage((prev) => prev ? { ...prev, pageNum: p, url: `/api/books/${encodeURIComponent(book.id)}/pdf-page/${p}` } : null)}
          />
        )}
      </React.Suspense>
    </>
  )
}

import React, { useState } from 'react'
import { Loader2, RefreshCw, ShieldCheck, Users } from 'lucide-react'
import type { SpoilerFreeRecapData, CharacterNode } from '../types'

interface CopilotRecapPanelProps {
  data: SpoilerFreeRecapData | null
  loading: boolean
  error: string
  isDark: boolean
  onReload: () => void
  onJumpToChapter?: (chapterIndex: number) => void
}

export const CopilotRecapPanel: React.FC<CopilotRecapPanelProps> = ({
  data, loading, error, isDark, onReload, onJumpToChapter,
}) => {
  const [selectedChar, setSelectedChar] = useState<CharacterNode | null>(null)
  const cardCls = isDark ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50 border-slate-200/80'

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs opacity-70">
        <Loader2 className="w-5 h-5 animate-spin text-[#1b88ee]" />
        <span>正在梳理防剧透脉络与人物图谱...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-500 space-y-2">
        <div>{error}</div>
        <button type="button" onClick={onReload} className="px-3 py-1.5 rounded-lg bg-rose-500 text-white flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" />重试
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="py-12 text-center space-y-3 text-xs opacity-75">
        <div>点击生成截至当前进度的防剧透前情回顾与人物关系。</div>
        <button type="button" onClick={onReload} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white font-medium">
          生成前情回顾
        </button>
      </div>
    )
  }

  const nodes = data.character_graph?.nodes || []
  const edges = data.character_graph?.edges || []

  return (
    <div className="space-y-4 text-xs">
      <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${cardCls}`}>
        <div className="flex items-center gap-2 text-emerald-500 font-medium">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{data.spoiler_lock_badge || `已锁定前 ${data.visible_chapters_count} 章，屏蔽后续剧透`}</span>
        </div>
        <button type="button" onClick={onReload} className="p-1.5 rounded-lg hover:bg-current/10" title="刷新">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {nodes.length > 0 && (
        <div className="space-y-2">
          <div className="font-semibold flex items-center gap-1.5 opacity-80">
            <Users className="w-3.5 h-3.5 text-[#1b88ee]" />人物图谱 ({nodes.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedChar(selectedChar?.id === node.id ? null : node)}
                className={`px-2.5 py-1 rounded-full border transition-colors ${
                  selectedChar?.id === node.id ? 'bg-[#1b88ee] text-white border-[#1b88ee]' : cardCls
                }`}
              >
                {node.name}
              </button>
            ))}
          </div>
          {selectedChar && (
            <div className={`p-3 rounded-xl border space-y-1.5 ${cardCls}`}>
              <div className="font-semibold text-sm">{selectedChar.name} <span className="text-[11px] font-normal opacity-70">· {selectedChar.role}</span></div>
              {selectedChar.statusUpToNow && <p className="opacity-85 leading-relaxed">{selectedChar.statusUpToNow}</p>}
              {selectedChar.traits?.length > 0 && (
                <div className="flex flex-wrap gap-1">{selectedChar.traits.map((t, i) => <span key={i} className="px-1.5 py-0.5 rounded bg-[#1b88ee]/10 text-[#1b88ee] text-[10px]">{t}</span>)}</div>
              )}
              {edges.filter((e) => e.source === selectedChar.id || e.target === selectedChar.id).length > 0 && (
                <div className="pt-1 border-t border-current/10 space-y-0.5 opacity-80">
                  {edges.filter((e) => e.source === selectedChar.id || e.target === selectedChar.id).map((e, i) => {
                    const otherId = e.source === selectedChar.id ? e.target : e.source
                    const otherName = nodes.find((n) => n.id === otherId)?.name || otherId
                    return <div key={i}>↔ {otherName}：{e.relation}</div>
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className="font-semibold opacity-80">章节脉络 ({data.recap_points?.length || 0})</div>
        {(data.recap_points || []).map((pt, idx) => (
          <div key={idx} className={`p-3 rounded-xl border space-y-1 ${cardCls}`}>
            <button
              type="button"
              onClick={() => onJumpToChapter?.(pt.chapter_index)}
              className="font-semibold text-[#1b88ee] hover:underline text-left"
            >
              {pt.chapter_title || `第 ${pt.chapter_index + 1} 章`}
            </button>
            <p className="leading-relaxed opacity-85">{pt.summary}</p>
            {pt.key_quote && <blockquote className="pl-2 border-l-2 border-[#1b88ee]/40 italic opacity-70">{pt.key_quote}</blockquote>}
          </div>
        ))}
      </div>
    </div>
  )
}

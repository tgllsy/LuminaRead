import React, { useMemo, useState } from 'react'
import { Loader2, RefreshCw, ShieldCheck, Users } from 'lucide-react'
import type { SpoilerFreeRecapData, CharacterNode, CharacterEdge } from '../types'

interface CopilotRecapPanelProps {
  data: SpoilerFreeRecapData | null
  loading: boolean
  error: string
  isDark: boolean
  onReload: () => void
  onJumpToChapter?: (chapterIndex: number) => void
}

const NODE_PALETTE = ['#1b88ee', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4']

const CharacterConstellation: React.FC<{
  nodes: CharacterNode[]
  edges: CharacterEdge[]
  selectedId: string | null
  isDark: boolean
  onSelect: (node: CharacterNode) => void
}> = ({ nodes, edges, selectedId, isDark, onSelect }) => {
  const layout = useMemo(() => {
    const visible = nodes.slice(0, 10)
    const cx = 180
    const cy = 108
    const pos = new Map<string, { x: number; y: number; color: string; node: CharacterNode }>()
    const useHub = visible.length >= 4
    const orbit = useHub ? visible.slice(1) : visible
    if (useHub) pos.set(visible[0].id, { x: cx, y: cy, color: NODE_PALETTE[0], node: visible[0] })
    orbit.forEach((node, i) => {
      const angle = (Math.PI * 2 * i) / Math.max(1, orbit.length) - Math.PI / 2
      const rx = visible.length === 1 ? 0 : 122
      const ry = visible.length === 1 ? 0 : 72
      pos.set(node.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        color: NODE_PALETTE[(useHub ? i + 1 : i) % NODE_PALETTE.length],
        node,
      })
    })
    return { visible, pos }
  }, [nodes])

  const connectedIds = useMemo(() => {
    const set = new Set<string>()
    if (!selectedId) return set
    set.add(selectedId)
    edges.forEach((e) => {
      if (e.source === selectedId) set.add(e.target)
      if (e.target === selectedId) set.add(e.source)
    })
    return set
  }, [edges, selectedId])

  return (
    <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-[#0e121b]/80 border-white/10' : 'bg-gradient-to-br from-slate-50 to-sky-50/40 border-slate-200/80'}`}>
      <svg viewBox="0 0 360 216" className="w-full h-48 select-none">
        <defs>
          <radialGradient id="constellationGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1b88ee" stopOpacity={isDark ? '0.18' : '0.1'} />
            <stop offset="100%" stopColor="#1b88ee" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="180" cy="108" rx="145" ry="86" fill="url(#constellationGlow)" />
        <ellipse cx="180" cy="108" rx="122" ry="72" fill="none" stroke={isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)'} strokeDasharray="3 5" />

        {edges.map((edge, i) => {
          const s = layout.pos.get(edge.source)
          const t = layout.pos.get(edge.target)
          if (!s || !t) return null
          const active = !selectedId || edge.source === selectedId || edge.target === selectedId
          const mx = (s.x + t.x) / 2
          const my = (s.y + t.y) / 2
          return (
            <g key={`${edge.source}-${edge.target}-${i}`} className="transition-opacity duration-300" opacity={active ? 1 : 0.16}>
              <line
                x1={s.x} y1={s.y} x2={t.x} y2={t.y}
                stroke={selectedId && active ? '#38bdf8' : isDark ? 'rgba(148,163,184,0.4)' : 'rgba(100,116,139,0.35)'}
                strokeWidth={selectedId && active ? 1.8 : 1.1}
              />
              {(selectedId ? active : edges.length <= 5) && edge.relation && (
                <text x={mx} y={my - 3} textAnchor="middle" fontSize="8.5" fill={isDark ? '#cbd5e1' : '#475569'}>
                  {edge.relation.slice(0, 8)}
                </text>
              )}
            </g>
          )
        })}

        {layout.visible.map((node) => {
          const item = layout.pos.get(node.id)
          if (!item) return null
          const isSelected = selectedId === node.id
          const dimmed = Boolean(selectedId && !connectedIds.has(node.id))
          return (
            <g
              key={node.id}
              transform={`translate(${item.x}, ${item.y})`}
              onClick={() => onSelect(node)}
              className="cursor-pointer transition-opacity duration-300"
              opacity={dimmed ? 0.3 : 1}
            >
              {isSelected && <circle r="21" fill={item.color} opacity="0.24" />}
              <circle
                r={isSelected ? 15.5 : 13}
                fill={isSelected ? item.color : isDark ? '#1e293b' : '#ffffff'}
                stroke={item.color}
                strokeWidth={isSelected ? 2.2 : 1.5}
              />
              <text
                y="3.5"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={isSelected ? '#ffffff' : isDark ? '#e2e8f0' : '#1e293b'}
              >
                {node.name.slice(0, 1)}
              </text>
              <text
                y={isSelected ? 27 : 25}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={isSelected ? '700' : '500'}
                fill={isDark ? '#e2e8f0' : '#334155'}
              >
                {node.name.slice(0, 6)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export const CopilotRecapPanel: React.FC<CopilotRecapPanelProps> = ({
  data, loading, error, isDark, onReload, onJumpToChapter,
}) => {
  const [selectedChar, setSelectedChar] = useState<CharacterNode | null>(null)
  const cardCls = isDark ? 'bg-slate-800/55 border-slate-700/70' : 'bg-white/75 border-slate-200/80 shadow-xs'

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs opacity-75">
        <Loader2 className="w-5 h-5 animate-spin text-[#1b88ee]" />
        <span>正在梳理防剧透脉络与人物图谱...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-500 space-y-2">
        <div>{error}</div>
        <button type="button" onClick={onReload} className="px-3 py-1.5 rounded-xl bg-rose-500 text-white flex items-center gap-1 active:scale-95 transition-transform">
          <RefreshCw className="w-3.5 h-3.5" />重试
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="py-12 text-center space-y-3 text-xs opacity-75">
        <div>点击生成截至当前进度的防剧透前情回顾与人物关系。</div>
        <button type="button" onClick={onReload} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white font-medium shadow-sm shadow-[#1b88ee]/25 active:scale-95 transition-transform">
          生成前情回顾
        </button>
      </div>
    )
  }

  const nodes = data.character_graph?.nodes || []
  const edges = data.character_graph?.edges || []
  const toggleChar = (node: CharacterNode) => setSelectedChar((prev) => (prev?.id === node.id ? null : node))

  return (
    <div className="space-y-4 text-xs animate-in fade-in-0">
      <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${cardCls}`}>
        <div className="flex items-center gap-2 text-emerald-500 font-medium">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{data.spoiler_lock_badge || `已锁定前 ${data.visible_chapters_count} 章，屏蔽后续剧透`}</span>
        </div>
        <button type="button" onClick={onReload} className="p-1.5 rounded-lg hover:bg-current/10 active:scale-90 transition-all" title="刷新">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {nodes.length > 0 && (
        <div className="space-y-2.5">
          <div className="font-semibold flex items-center gap-1.5 opacity-80">
            <Users className="w-3.5 h-3.5 text-[#1b88ee]" />人物星图 ({nodes.length})
          </div>
          <CharacterConstellation nodes={nodes} edges={edges} selectedId={selectedChar?.id ?? null} isDark={isDark} onSelect={toggleChar} />
          <div className="flex flex-wrap gap-1.5">
            {nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => toggleChar(node)}
                className={`px-2.5 py-1 rounded-full border transition-all active:scale-95 ${
                  selectedChar?.id === node.id ? 'bg-[#1b88ee] text-white border-[#1b88ee] shadow-sm shadow-[#1b88ee]/25' : `${cardCls} hover:border-[#1b88ee]/40`
                }`}
              >
                {node.name}
              </button>
            ))}
          </div>
          {selectedChar && (
            <div className={`p-3.5 rounded-2xl border space-y-1.5 animate-in fade-in-0 slide-in-from-bottom-2 ${cardCls}`}>
              <div className="font-semibold text-sm">{selectedChar.name} <span className="text-[11px] font-normal opacity-70">· {selectedChar.role}</span></div>
              {selectedChar.statusUpToNow && <p className="opacity-85 leading-relaxed">{selectedChar.statusUpToNow}</p>}
              {selectedChar.traits?.length > 0 && (
                <div className="flex flex-wrap gap-1">{selectedChar.traits.map((t, i) => <span key={i} className="px-2 py-0.5 rounded-full bg-[#1b88ee]/10 text-[#1b88ee] text-[10px]">{t}</span>)}</div>
              )}
              {edges.filter((e) => e.source === selectedChar.id || e.target === selectedChar.id).length > 0 && (
                <div className="pt-1.5 border-t border-current/10 space-y-0.5 opacity-80">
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

      <div className="space-y-2.5">
        <div className="font-semibold opacity-80">章节脉络 ({data.recap_points?.length || 0})</div>
        <div className="relative pl-5 space-y-3">
          <div className="pointer-events-none absolute left-[6px] top-2.5 bottom-2.5 w-px bg-gradient-to-b from-[#1b88ee]/70 via-[#1b88ee]/25 to-transparent" />
          {(data.recap_points || []).map((pt, idx) => (
            <div key={idx} className={`relative p-3 rounded-xl border space-y-1 transition-all hover:border-[#1b88ee]/40 ${cardCls}`}>
              <span className={`absolute -left-[18px] top-3.5 w-2.5 h-2.5 rounded-full bg-[#1b88ee] ring-4 ${isDark ? 'ring-[#14171f]' : 'ring-white'}`} />
              <button
                type="button"
                onClick={() => onJumpToChapter?.(pt.chapter_index)}
                className="font-semibold text-[#1b88ee] hover:underline text-left"
              >
                {pt.chapter_title || `第 ${pt.chapter_index + 1} 章`}
              </button>
              <p className="leading-relaxed opacity-85">{pt.summary}</p>
              {pt.key_quote && <blockquote className="pl-2.5 border-l-2 border-[#1b88ee]/45 italic opacity-70">{pt.key_quote}</blockquote>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

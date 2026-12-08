import type { ReaderTypography, HighlightItem } from '../../shared/types'

export const FONTS: ReadonlyArray<{ id: ReaderTypography['fontFamily']; label: string; shortLabel: string }> = [
  { id: 'kaiti', label: '霞鹜文楷', shortLabel: '文楷' },
  { id: 'serif', label: '思源宋体', shortLabel: '宋体' },
  { id: 'sans', label: '思源黑体', shortLabel: '黑体' },
  { id: 'fangsong', label: '经典仿宋', shortLabel: '仿宋' },
  { id: 'system-sans', label: '系统黑体', shortLabel: '系统' },
  { id: 'kaiti-classic', label: '华文楷体', shortLabel: '华楷' },
  { id: 'mono', label: '等宽代码', shortLabel: '等宽' },
]

export const THEME_OPTIONS: ReadonlyArray<{
  theme: ReaderTypography['theme']
  bgTexture: NonNullable<ReaderTypography['bgTexture']>
  label: string
  swatch: string
  darkText?: boolean
}> = [
  { theme: 'light', bgTexture: 'plain', label: '纯白', swatch: 'bg-white border-slate-200', darkText: true },
  { theme: 'light', bgTexture: 'paper', label: '宣纸', swatch: 'bg-[#f5f4f0] border-[#dedad0]', darkText: true },
  { theme: 'parchment', bgTexture: 'plain', label: '羊皮纸', swatch: 'bg-[#f6efe2] border-[#decbb1]', darkText: true },
  { theme: 'parchment', bgTexture: 'dune', label: '暖阳沙丘', swatch: 'bg-gradient-to-b from-[#f9f2ec] via-[#f2dfd0] to-[#e5cbb4] border-[#dec6b0]', darkText: true },
  { theme: 'sepia_green', bgTexture: 'plain', label: '护眼绿', swatch: 'bg-[#dcecd2] border-[#b7d3a8]', darkText: true },
  { theme: 'light', bgTexture: 'moonlight', label: '静谧月夜', swatch: 'bg-gradient-to-br from-[#b0cee6] via-[#c2dced] to-[#e2f0f9] border-[#b9d4e8]', darkText: true },
  { theme: 'eink', bgTexture: 'grain', label: 'E-Ink', swatch: 'bg-[#f1f3f5] border-slate-300', darkText: true },
  { theme: 'dark', bgTexture: 'plain', label: '暗夜', swatch: 'bg-[#0c0e14] border-slate-700', darkText: false },
]

export const PAGE_TURN_OPTIONS: ReadonlyArray<{ id: NonNullable<ReaderTypography['pageTurnAnimation']>; label: string }> = [
  { id: 'curl', label: '仿真卷页' },
  { id: 'slide', label: '流畅滑动' },
  { id: 'instant', label: '无动画' },
]

export const HIGHLIGHT_COLORS: ReadonlyArray<{ id: HighlightItem['color']; label: string; dot: string; ring: string }> = [
  { id: 'yellow', label: '暖阳黄', dot: 'bg-amber-400', ring: 'ring-amber-400/50' },
  { id: 'blue', label: '晴空蓝', dot: 'bg-[#1b88ee]', ring: 'ring-[#1b88ee]/50' },
  { id: 'pink', label: '樱花粉', dot: 'bg-rose-400', ring: 'ring-rose-400/50' },
  { id: 'green', label: '竹林绿', dot: 'bg-emerald-500', ring: 'ring-emerald-500/50' },
  { id: 'purple', label: '丁香紫', dot: 'bg-purple-500', ring: 'ring-purple-500/50' },
]

export const HIGHLIGHT_STYLES: ReadonlyArray<{ id: HighlightItem['style_type']; label: string }> = [
  { id: 'marker', label: '马克笔' },
  { id: 'wavy', label: '波浪线' },
  { id: 'underline', label: '下划线' },
]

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
}> = [
  { theme: 'light', bgTexture: 'plain', label: '纯白', swatch: 'bg-white border-slate-200' },
  { theme: 'light', bgTexture: 'paper', label: '宣纸', swatch: 'bg-[#f5f4f0] border-stone-300' },
  { theme: 'parchment', bgTexture: 'plain', label: '羊皮纸', swatch: 'bg-[#f3ead8] border-[#e0d2b6]' },
  { theme: 'sepia_green', bgTexture: 'plain', label: '护眼绿', swatch: 'bg-[#d6ebd2] border-[#b7d9b3]' },
  { theme: 'eink', bgTexture: 'grain', label: '墨水屏', swatch: 'bg-[#f1f3f5] border-slate-300' },
  { theme: 'dark', bgTexture: 'plain', label: '暗夜', swatch: 'bg-[#0a0b0d] border-slate-700' },
]

export const HIGHLIGHT_COLORS: ReadonlyArray<{ id: HighlightItem['color']; label: string; dot: string }> = [
  { id: 'yellow', label: '黄', dot: 'bg-amber-400' },
  { id: 'blue', label: '蓝', dot: 'bg-[#1b88ee]' },
  { id: 'pink', label: '粉', dot: 'bg-rose-400' },
  { id: 'green', label: '绿', dot: 'bg-emerald-500' },
  { id: 'purple', label: '紫', dot: 'bg-purple-500' },
]

export const HIGHLIGHT_STYLES: ReadonlyArray<{ id: HighlightItem['style_type']; label: string }> = [
  { id: 'marker', label: '马克笔' },
  { id: 'wavy', label: '波浪线' },
  { id: 'underline', label: '下划线' },
]

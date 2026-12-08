import type { ReaderTypography } from '../../shared/types'

export function getSurfaceClass(theme: ReaderTypography['theme'] | boolean = 'parchment'): string {
  if (theme === true || theme === 'dark') return 'bg-[#1a1d24] text-slate-100 border-slate-700/80'
  if (theme === 'parchment') return 'bg-[#fbf7ee] text-[#2c241b] border-[#e7dcc5]'
  if (theme === 'sepia_green') return 'bg-[#eef5ef] text-[#1e2d24] border-[#cfe0d4]'
  return 'bg-white text-slate-900 border-slate-200'
}

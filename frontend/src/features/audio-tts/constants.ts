import type { NeuralVoiceOption, SleepTimerMode } from './types'
import { STORAGE_KEYS, getBookTtsCheckpointKey } from '../../shared/storage/safeStorage'

export { getBookTtsCheckpointKey }
export const TTS_PREFS_STORAGE_KEY = STORAGE_KEYS.TTS_PREFS
export const TTS_GLOBAL_CHECKPOINT_KEY = STORAGE_KEYS.TTS_GLOBAL_CHECKPOINT

export const DEFAULT_VOICES: NeuralVoiceOption[] = [
  { id: 'drama-yunxi-xiaoxiao', name: '广播剧 · 云希旁白+晓晓对白', shortName: '广播剧 (云希/晓晓)', badge: '双角色广播剧', category: 'flagship', recommended: true, gender: 'male', lang: 'zh-CN', description: '云希旁白 + 晓晓对白' },
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓 · 温暖自然女声', shortName: '晓晓 (女声)', badge: '旗舰推荐', category: 'flagship', recommended: true, gender: 'female', lang: 'zh-CN', description: '温暖细腻的超拟人女声' },
  { id: 'zh-CN-YunxiNeural', name: '云希 · 清澈书生男声', shortName: '云希 (男声)', badge: '书卷叙事', category: 'flagship', recommended: true, gender: 'male', lang: 'zh-CN', description: '温和清澈的书卷气男声' },
  { id: 'zh-CN-YunjianNeural', name: '云健 · 磁性沉稳男声', shortName: '云健 (演播)', badge: '磁性演播', category: 'flagship', recommended: true, gender: 'male', lang: 'zh-CN', description: '浑厚磁性的剧场感男声' },
]

export const SPEED_PRESETS = [0.75, 0.9, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0]

export const SLEEP_TIMER_OPTIONS: Array<{ id: SleepTimerMode; mins: number; label: string }> = [
  { id: 'off', mins: 0, label: '关闭' },
  { id: '15', mins: 15, label: '15 分钟' },
  { id: '30', mins: 30, label: '30 分钟' },
  { id: '45', mins: 45, label: '45 分钟' },
  { id: '60', mins: 60, label: '60 分钟' },
  { id: 'chapter_end', mins: -1, label: '播完本章' },
]

export const DEFAULT_THEATER_PARAGRAPHS = ['点击任意书籍进入阅读，即可开启神经语音沉浸听书体验。']

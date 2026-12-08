import React, { useState, useEffect } from 'react'
import { X, Save, Wifi, Loader2, Check } from 'lucide-react'
import { discoveryApi } from '../api/discoveryApi'
import type { SourceSettingsModalProps, BookSourceConfig } from '../types'

export const SourceSettingsModal: React.FC<SourceSettingsModalProps> = ({ isOpen, onClose, asPage = false }) => {
  const [sources, setSources] = useState<BookSourceConfig[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [form, setForm] = useState<Partial<BookSourceConfig>>({})
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    discoveryApi.fetchSources().then((list) => {
      setSources(list)
      if (list[0]) { setSelectedId(list[0].id); setForm(list[0]) }
    }).catch(() => {})
  }, [isOpen])

  if (!isOpen) return null

  const selectSource = (s: BookSourceConfig) => { setSelectedId(s.id); setForm(s); setMsg('') }

  const handleSave = async () => {
    if (!selectedId) return
    setSaving(true); setMsg('')
    try {
      const updated = await discoveryApi.updateSource(selectedId, form)
      if (updated) setSources((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setMsg('已保存配置')
    } catch (e: any) {
      setMsg(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    if (!selectedId) return
    setTesting(true); setMsg('')
    try {
      const res = await discoveryApi.testSourceConnectivity({
        source_id: selectedId, base_url: form.base_url || '', proxy_url: form.proxy_url,
      })
      setMsg(`${res.status}: ${res.message} (${res.latency_ms}ms)`)
    } catch (e: any) {
      setMsg(e?.message || '连通性测试失败')
    } finally {
      setTesting(false)
    }
  }

  const body = (
    <div className={`w-full ${asPage ? 'max-w-5xl mx-auto px-4 py-6' : 'max-w-3xl max-h-[85vh] rounded-2xl border shadow-2xl bg-white dark:bg-[#161922] border-slate-200 dark:border-slate-800 p-5 overflow-y-auto'}`}>
      <header className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
        <h2 className="text-lg font-bold">书源与代理配置</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-4 h-4" /></button>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1.5">
          {sources.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => selectSource(s)}
              className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between ${
                selectedId === s.id ? 'border-[#1b88ee] bg-[#1b88ee]/10 font-semibold' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <span className="truncate">{s.name}</span>
              <span className={`w-2 h-2 rounded-full ${s.enabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            </button>
          ))}
        </div>
        <div className="md:col-span-2 space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          <label className="flex items-center justify-between">
            <span className="font-medium">启用此书源</span>
            <input type="checkbox" checked={Boolean(form.enabled)} onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))} />
          </label>
          <div className="space-y-1">
            <div className="text-slate-500">书源地址 (Base URL)</div>
            <input value={form.base_url || ''} onChange={(e) => setForm((p) => ({ ...p, base_url: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent" />
          </div>
          <div className="space-y-1">
            <div className="text-slate-500">代理地址 (可选)</div>
            <input value={form.proxy_url || ''} onChange={(e) => setForm((p) => ({ ...p, proxy_url: e.target.value }))} placeholder="http://127.0.0.1:7890" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent" />
          </div>
          <div className="space-y-1">
            <div className="text-slate-500">API Key / Token (可选)</div>
            <input value={form.auth_config?.api_key || ''} onChange={(e) => setForm((p) => ({ ...p, auth_config: { ...(p.auth_config || {}), api_key: e.target.value } }))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent" />
          </div>
          {msg && <div className="text-xs text-[#1b88ee] flex items-center gap-1"><Check className="w-3.5 h-3.5" />{msg}</div>}
          <div className="flex items-center gap-2 pt-2">
            <button type="button" disabled={saving} onClick={handleSave} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white font-medium flex items-center gap-1.5">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}保存配置
            </button>
            <button type="button" disabled={testing} onClick={handleTest} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5">
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}测试连通
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return asPage ? body : <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">{body}</div>
}

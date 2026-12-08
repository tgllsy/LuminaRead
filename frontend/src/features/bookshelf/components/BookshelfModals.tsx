import React, { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import type { BookSummary, ReadingLibrary, LibraryFormData } from '../types'

const LIB_COLORS = ['#1b88ee', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b']

export const LibraryModal: React.FC<{
  editing: ReadingLibrary | null
  isOpen: boolean
  onClose: () => void
  onSave: (form: LibraryFormData) => Promise<void>
}> = ({ editing, isOpen, onClose, onSave }) => {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(LIB_COLORS[0])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setName(editing?.name || '')
    setDescription(editing?.description || '')
    setColor(editing?.color || LIB_COLORS[0])
  }, [isOpen, editing])

  if (!isOpen) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      await onSave({ id: editing?.id, name: name.trim(), description: description.trim(), icon: editing?.icon || 'book', color })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161922] p-5 space-y-4 text-xs shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">{editing ? '编辑藏书馆' : '新建藏书馆'}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-current/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-1">
          <div className="text-slate-500">名称</div>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：计算机经典、历史随笔" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
        </div>
        <div className="space-y-1">
          <div className="text-slate-500">简介 (可选)</div>
          <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500">主题色：</span>
          {LIB_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} style={{ backgroundColor: c }} className={`w-6 h-6 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-[#1b88ee]' : ''}`} />
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700">取消</button>
          <button type="submit" disabled={saving || !name.trim()} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white font-medium disabled:opacity-50">{saving ? '保存中...' : '保存'}</button>
        </div>
      </form>
    </div>
  )
}

export const OrganizeBookModal: React.FC<{
  book: BookSummary | null
  libraries: ReadingLibrary[]
  onClose: () => void
  onSave: (bookId: string, payload: { library_id: string; category: string; tags: string[] }) => Promise<void>
}> = ({ book, libraries, onClose, onSave }) => {
  const [libraryId, setLibraryId] = useState('')
  const [category, setCategory] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!book) return
    setLibraryId(book.library_id || libraries[0]?.id || 'default')
    setCategory(book.category || '')
    setTagsText((book.tags || []).join(', '))
  }, [book, libraries])

  if (!book) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const tags = tagsText.split(/[,，]/).map((s) => s.trim()).filter(Boolean)
      await onSave(book.id, { library_id: libraryId, category: category.trim(), tags })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161922] p-5 space-y-4 text-xs shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold truncate pr-2">归类《{book.title}》</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-current/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-1">
          <div className="text-slate-500">所属藏书馆</div>
          <select value={libraryId} onChange={(e) => setLibraryId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
            {libraries.map((lib) => <option key={lib.id} value={lib.id}>{lib.name}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <div className="text-slate-500">分类</div>
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="文学 / 社科 / 技术..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
        </div>
        <div className="space-y-1">
          <div className="text-slate-500">标签（逗号分隔）</div>
          <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="精读, 经典" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700">取消</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white font-medium disabled:opacity-50">{saving ? '保存中...' : '确定'}</button>
        </div>
      </form>
    </div>
  )
}

import React from 'react'

const MARKS = [
  { label: 'B', insert: '**粗体**', title: '加粗' },
  { label: '==高亮==', insert: '##高亮##', title: '高亮' },
  { label: '"引用"', insert: '>>引用<<', title: '引用' },
  { label: '— 分割线', insert: '\n===\n', title: '分割线' },
  { label: '💰', insert: '💰', title: 'emoji' },
  { label: '📈', insert: '📈', title: 'emoji' },
  { label: '🎯', insert: '🎯', title: 'emoji' },
  { label: '🔥', insert: '🔥', title: 'emoji' },
  { label: '💡', insert: '💡', title: 'emoji' },
  { label: '🚀', insert: '🚀', title: 'emoji' },
]

export default function EditorToolbar({ textareaRef }) {
  const insert = (text) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const before = ta.value.substring(0, start)
    const after = ta.value.substring(end)
    ta.value = before + text + after
    const newPos = start + text.length
    ta.selectionStart = ta.selectionEnd = newPos
    ta.focus()
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  }

  return (
    <div className="editor-toolbar">
      {MARKS.map((m, i) => (
        <span key={i} className="editor-tb-btn" onClick={() => insert(m.insert)} title={m.title}>
          {m.label === 'B' ? <strong>B</strong> : m.label}
        </span>
      ))}
    </div>
  )
}

import React, { useState } from 'react'

export default function TitleEditor({ blog, onUpdate }) {
  const [showVariants, setShowVariants] = useState(false)

  return (
    <div className="phone-header">
      <input
        className="title-input"
        value={blog.title || ''}
        onChange={e => onUpdate({ title: e.target.value })}
        placeholder="点击编辑标题..."
      />
      {blog.titleVariants?.length > 0 && (
        <div style={{ textAlign: 'center', marginTop: 4 }}>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => setShowVariants(!showVariants)}
          >
            📝 其他标题方案 ({blog.titleVariants.length})
          </button>
          {showVariants && (
            <div style={{
              marginTop: 8, padding: 8, background: '#f9f9f9',
              borderRadius: 8, fontSize: 13, textAlign: 'left'
            }}>
              {blog.titleVariants.map((v, i) => (
                <div
                  key={i}
                  style={{
                    padding: '6px 8px', cursor: 'pointer', borderRadius: 4,
                    marginBottom: 2
                  }}
                  onClick={() => { onUpdate({ title: v }); setShowVariants(false) }}
                  onMouseEnter={e => e.target.style.background = '#f0f0f0'}
                  onMouseLeave={e => e.target.style.background = 'transparent'}
                >
                  {v}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

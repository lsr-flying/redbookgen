import React, { useMemo } from 'react'

const EMOJI_RE = /(\p{Emoji_Presentation}|\p{Emoji}\uFE0F)/gu

function splitText(text) {
  const parts = text.split(EMOJI_RE)
  const result = []
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue
    const isEmoji = i % 2 === 1
    result.push(isEmoji
      ? <span key={i} className="rich-emoji">{parts[i]}</span>
      : parts[i]
    )
  }
  return result.length > 0 ? result : text
}

export default function RichContent({ text, small, plain }) {
  if (!text) return null

  if (plain) {
    const clean = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/##([^#]+)##/g, '$1').replace(/>>([^>]+)<</g, '$1').replace(/={3,}/g, '')
    return <span>{clean}</span>
  }

  const parts = useMemo(() => text.split(/(\*\*[^*]+\*\*|##[^#]+##|>>[^>]+<<|={3,})/g), [text])

  return (
    <span>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className="rich-bold">{part.slice(2, -2)}</strong>
        }
        if (part.startsWith('##') && part.endsWith('##')) {
          return <mark key={i} className="rich-highlight">{part.slice(2, -2)}</mark>
        }
        if (part.startsWith('>>') && part.endsWith('<<')) {
          return <em key={i} className="rich-quote">{part.slice(2, -2)}</em>
        }
        if (/^={3,}$/.test(part.trim())) {
          return <span key={i} className="rich-divider" />
        }
        return <span key={i}>{splitText(part)}</span>
      })}
    </span>
  )
}

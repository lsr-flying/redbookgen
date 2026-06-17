function convertRich(text) {
  const parts = (text || '').split(/(\*\*[^*]+\*\*|##[^#]+##|>>[^>]+<<|={3,})/g)
  return parts.map(part => {
    if (part.startsWith('**') && part.endsWith('**'))
      return `<strong style="color:#e74c3c;font-weight:700">${esc(part.slice(2,-2))}</strong>`
    if (part.startsWith('##') && part.endsWith('##'))
      return `<mark style="background:linear-gradient(180deg,transparent 60%,#ffe066 60%);padding:0 4px;font-weight:600">${esc(part.slice(2,-2))}</mark>`
    if (part.startsWith('>>') && part.endsWith('<<'))
      return `<em style="display:block;font-style:italic;color:#888;padding:6px 12px;margin:6px 0;border-left:3px solid #fe2c55;text-align:left;background:#fafafa;border-radius:0 6px 6px 0">${esc(part.slice(2,-2))}</em>`
    if (/^={3,}$/.test(part.trim()))
      return `<hr style="border:none;height:1px;background:linear-gradient(90deg,transparent,#ddd,transparent);margin:10px 0">`
    return esc(part)
  }).join('')
}

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
}

export function exportHtml(blog, baseUrl = '') {
  const { title, pages = [], body = '', tags = [] } = blog

  const pageHtml = pages.map((p, i) => {
    const imgSrc = p.imageUrl ? (p.imageUrl.startsWith('http') ? p.imageUrl : `${baseUrl}${p.imageUrl}`) : ''
    return `
    <div class="page ${p.type}">
      <div class="page-num"><span>${i + 1}/${pages.length}</span><span class="page-type">${p.type === 'cover' ? '封面' : p.type === 'footer' ? '尾页' : '正文'}</span></div>
      ${imgSrc ? `<div class="page-img-wrap"><img src="${esc(imgSrc)}" alt=""/></div>` : '<div class="page-img-placeholder">🖼️</div>'}
      ${pages.length > 1 ? `<div class="carousel-nav"><button disabled>‹</button><div class="carousel-dots">${pages.map((_, di) => `<div class="carousel-dot${di === i ? ' active' : ''}"></div>`).join('')}</div><button disabled>›</button></div>` : ''}
      <div class="page-content">${convertRich(p.content)}</div>
    </div>`
  }).join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;padding:20px;color:#333}
.container{max-width:420px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.08)}
.title{font-size:20px;font-weight:700;text-align:center;padding:20px 16px 12px;border-bottom:1px solid #f0f0f0}
.carousel{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.carousel::-webkit-scrollbar{display:none}
.page{min-width:100%;scroll-snap-align:start;padding:20px 20px 8px;display:flex;flex-direction:column;align-items:center;background:#fff;border-bottom:1px solid #f0f0f0;position:relative}
.page-num{font-size:11px;color:#bbb;margin-bottom:6px;align-self:flex-start;display:flex;align-items:center;gap:6px}
.page-type{font-size:10px;padding:1px 8px;border-radius:8px;background:#f0f0f0;color:#999}
.page-img-wrap{width:100%;aspect-ratio:2/3;overflow:hidden;border-radius:10px;margin-bottom:8px;flex-shrink:0}
.page-img-wrap img{width:100%;height:100%;object-fit:cover}
.page-img-placeholder{width:100%;aspect-ratio:2/3;display:flex;align-items:center;justify-content:center;background:#fafafa;border-radius:10px;margin-bottom:8px;font-size:48px;color:#ddd;flex-shrink:0}
.page-content{font-size:15px;line-height:1.8;text-align:center;white-space:pre-wrap;word-break:break-word;width:100%}
.carousel-nav{display:flex;align-items:center;justify-content:center;gap:12px;padding:4px 0 2px}
.carousel-nav button{background:#f0f0f0;border:none;width:26px;height:26px;border-radius:50%;cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center}
.carousel-nav button:hover{background:#ddd}
.carousel-dots{display:flex;gap:4px}
.carousel-dot{width:6px;height:6px;border-radius:50%;background:#ddd}
.carousel-dot.active{width:18px;border-radius:3px;background:#fe2c55}
.body-section{padding:16px 20px;font-size:14px;line-height:1.7;white-space:pre-wrap;border-bottom:1px solid #f0f0f0}
.body-section strong{color:#e74c3c;font-weight:700}
.tags{padding:12px 20px 16px;display:flex;flex-wrap:wrap;gap:6px}
.tag{background:#f0f0f0;color:#666;padding:3px 10px;border-radius:14px;font-size:12px}
.dot-nav{display:flex;justify-content:center;gap:4px;padding:10px 0}
.dot{width:6px;height:6px;border-radius:50%;background:#ddd}
.footer{text-align:center;padding:12px;font-size:11px;color:#ccc;border-top:1px solid #f0f0f0}
</style>
</head>
<body>
<div class="container">
  <div class="title">${esc(title)}</div>
  <div class="carousel">${pageHtml}</div>
  <div class="dot-nav">${pages.map(() => '<div class="dot"></div>').join('')}</div>
  <div class="body-section">${convertRich(body)}</div>
  <div class="tags">${tags.map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>
  <div class="footer">由小红书博客生成器生成</div>
</div>
</body>
</html>`
}

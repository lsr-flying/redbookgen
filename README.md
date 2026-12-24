# 小红书博客生成器 (RedBookGen)

基于 DeepSeek AI 的小红书图文笔记创作工具，专为财经证券领域设计。输入主题，AI 根据创作工作流自动生成完整的小红书笔记，包含标题、多页图文卡片、正文和标签。

## 功能特性

- 🤖 **AI 智能生成** — 基于 skill.md 工作流，DeepSeek API 驱动
- 📱 **小红书风格预览** — 手机壳模拟，轮播卡片沉浸式查看
- 🎨 **富文本渲染** — 支持 **粗体**、##高亮##、>>引用<<、emoji 等格式
- 🖼️ **图片支持** — AI 生成海报级图片 prompt，一键复制，支持粘贴/上传替换
- ✏️ **实时编辑** — 标题、文案、标签均可直接编辑，自动保存
- 💾 **数据持久化** — 文件系统存储，刷新页面可恢复
- 🔄 **续改优化** — 不满意可基于历史对话继续优化
- 📤 **HTML 导出** — 导出完整的小红书预览页面

## 技术栈

| 层 | 技术 |
|------|------|
| 前端 | React 18 + Vite |
| 后端 | Node.js + Express |
| AI | DeepSeek API (OpenAI 兼容 SDK) |
| 存储 | 文件系统 (JSON) |

## 快速开始

### 前置要求

- Node.js >= 18
- DeepSeek API Key (https://platform.deepseek.com)

### 安装

```bash
# 1. 克隆项目
git clone https://github.com/lsr-flying/redbookgen.git
cd redbookgen

# 2. 安装依赖
cd backend && npm install && cd ../frontend && npm install && cd ..

# 3. 配置环境变量（可从 backend/.env.example 复制为 backend/.env）
# 编辑 backend/.env:
# DEEPSEEK_API_KEY=sk-your-key-here
# 登录功能必需（缺失/无效时后端 fail-closed：登录返回 503，受保护接口返回 401）：
#   AUTH_USERS=<username>:scrypt:<saltHex>:<hashHex>
#   SESSION_SECRET=<至少 32 字符的长随机串，如 openssl rand -base64 48 的输出>
# 生成 AUTH_USERS 条目（密码从标准输入读取、不回显、不保存明文）：
#   cd backend && node scripts/hash-password.mjs superpower
# 注意：.env.example 中的占位符无效；为已有用户更换密码时替换其条目，
# 不要追加同名条目（重复用户名会使登录 fail-closed）；所有登录用户共享同一份数据。
# 本地 HTTP 开发保持 COOKIE_SECURE=false；启用 HTTPS 后设为 true。
```

### 启动

```bash
# 方式一：一键启动
./start.sh

# 方式二：分别启动
# 终端1 - 后端
cd backend && npm run dev

# 终端2 - 前端
cd frontend && npm start
```

访问 http://localhost:5173

### 使用

1. 在左侧输入 DeepSeek API Key
2. 输入博客主题（如"写一篇新手基金定投入门"）
3. 点击「✨ 生成」等待 AI 创作
4. 右侧预览效果，可编辑/复制文案
5. 不满意可输入新要求后点击「🔄 续改优化」
6. 图片生成：复制图片 Prompt → 到 Midjourney/豆包等平台生成 → 粘贴回编辑器
7. 完成后点击「📤 导出HTML」下载

## 项目结构

```
redbookgen/
├── backend/              # Node.js 后端
│   ├── src/
│   │   ├── index.js          # Express 入口
│   │   ├── routes/blog.js    # 博客 CRUD + SSE 生成
│   │   ├── services/
│   │   │   ├── deepseek.js   # DeepSeek API (skill.md 注入)
│   │   │   ├── fileStore.js  # 文件系统存储
│   │   │   └── htmlExporter.js # HTML 导出
│   │   └── data/             # JSON 数据存储
│   └── .env
├── frontend/             # React 前端
│   ├── src/
│   │   ├── App.jsx           # 主应用
│   │   ├── App.css           # 全局样式
│   │   ├── hooks/useBlog.js  # 数据管理 Hook
│   │   └── components/
│   │       ├── LeftPanel.jsx      # 左侧：输入 + 进度 + 日志
│   │       ├── RightPanel.jsx     # 右侧：预览 + 编辑面板
│   │       ├── PreviewCard.jsx    # 卡片组件
│   │       ├── ImageSlot.jsx      # 图片插槽
│   │       ├── RichContent.jsx    # 富文本渲染
│   │       └── TitleEditor.jsx    # 标题编辑器
│   └── index.html
├── skill.md                  # AI 工作流 prompt
├── start.sh                  # 一键启动脚本
├── deploy/                   # 服务端部署脚本 / systemd / nginx 配置
└── README.md
```

## API 接口

| Method | Path | 说明 |
|--------|------|------|
| GET | /api/health | 健康检查（公开，无需登录） |
| POST | /api/auth/login | 登录（公开；`{username,password}`，成功设置 HttpOnly 会话 Cookie，失败 401，限流 429） |
| POST | /api/auth/logout | 退出登录（清除并吊销当前会话 Cookie） |
| GET | /api/auth/me | 当前登录会话（已登录 200，未登录 401） |
| GET | /api/blog | 博客列表（需登录） |
| POST | /api/blog/generate | 生成博客 (SSE，需登录) |
| GET | /api/blog/:id | 博客详情（需登录） |
| PUT | /api/blog/:id | 更新博客（需登录） |
| DELETE | /api/blog/:id | 删除博客（需登录） |
| POST | /api/blog/:id/regenerate | 续改优化 (SSE，需登录) |
| POST | /api/blog/:id/image | 上传图片（需登录） |
| GET | /api/blog/:id/export | 导出 HTML（需登录） |

> 除 `GET /api/health` 和 `/api/auth/login|logout|me` 外，所有 `/api/blog/*`、`/api/reference-images`、`/data/images/*`、`/reference-images/*` 以及未知 `/api/*` 都需要登录 Cookie（未登录返回 `401 {"error":"未登录"}`）。登录相关环境变量与部署说明见 [`backend/.env.example`](backend/.env.example) 和 [`deploy/README.md`](deploy/README.md)。

## 文案格式标记

在文案中使用以下标记增强展示效果：

| 标记 | 效果 |
|------|------|
| `**粗体**` | 红色加粗重点 |
| `##高亮##` | 荧光笔高亮 |
| `>>引用<<` | 引用块样式 |
| `===` | 分隔线 |
| `💰📈🎯` | emoji 自动放大 |

## 生产部署

Debian 13 + nginx + systemd 的服务端部署（含 GitHub main 自动部署）见 [deploy/README.md](deploy/README.md)。
配置模板见 [`backend/.env.example`](backend/.env.example)；真实密钥只放在服务器上的 `backend/.env`，不要提交到仓库。

## 许可证

MIT

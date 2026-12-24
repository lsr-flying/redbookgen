# RedBookGen 服务端部署（Debian 13 + nginx + systemd）

本目录包含把 RedBookGen 部署到单台 Debian 13 x86_64 服务器的全部仓库侧配置：

| 文件 | 作用 |
|------|------|
| `deploy.sh` | 拉取 `origin/main` + 安装依赖 + 构建前端 + 重启后端（可手动以 root 执行） |
| `autodeploy.sh` | 轮询包装脚本：无新提交时静默退出，有新提交时调用 `deploy.sh` |
| `redbookgen-backend.service` | 后端 systemd 服务，以 `redbook` 用户运行 |
| `redbookgen-autodeploy.service` / `.timer` | 每分钟检查一次 `origin/main` 并自动部署 |
| `nginx-redbookgen.conf` | nginx 站点配置：80 端口提供前端静态文件，并反向代理后端 |

目标架构：

```
浏览器 ──> nginx :80
             ├── /                    -> /opt/redbookgen/frontend/dist (Vite 构建产物)
             ├── /api/                -> 127.0.0.1:3001 (Express 后端，含 SSE)
             ├── /data/images/        -> 127.0.0.1:3001 (用户上传/AI 生成的图片)
             └── /reference-images/   -> 127.0.0.1:3001 (内置参考图)

systemd:
  redbookgen-backend.service   User=redbook  WorkingDirectory=/opt/redbookgen/backend
                               ExecStart=/usr/bin/node src/index.js
  redbookgen-autodeploy.timer  OnCalendar=每分钟 -> redbookgen-autodeploy.service (root)
```

## 服务器上各路径/配置事实

- 代码目录：`/opt/redbookgen`，`main` 分支，属主 `redbook:redbook`。
- 后端入口：`/opt/redbookgen/backend/src/index.js`，启动命令 `node src/index.js`（工作目录 `/opt/redbookgen/backend`）。
- 后端端口：`3001`（`PORT` 环境变量可改，默认 3001）；生产 systemd 单元强制 `HOST=127.0.0.1`，只监听回环地址，由 nginx 对外提供服务。
- API 前缀：`/api`（健康检查 `GET /api/health`）。
- 前端构建产物：`/opt/redbookgen/frontend/dist`（`npm run build` 输出）。
- 运行时数据：`/opt/redbookgen/backend/src/data/`
  - 博客 JSON：`/opt/redbookgen/backend/src/data/*.json`
  - 图片：`/opt/redbookgen/backend/src/data/images/*`
  - 这些路径已写入 `.gitignore`（仅保留 `data/.gitkeep`），后端启动时也会自动 `mkdir -p` 创建。
  - `deploy.sh` 只做 `git checkout -f` / `git reset --hard`，**从不执行 `git clean`**，所以数据目录、`backend/.env`、`frontend/dist`、`node_modules` 都不会被部署覆盖/删除，数据在部署后保留。
- 密钥文件：`/opt/redbookgen/backend/.env`（已 gitignore，属主 `redbook`，权限 `600`）；模板为仓库内 `backend/.env.example`。
- 部署日志：`/var/log/redbookgen-deploy.log`。

后端读取的环境变量（见 `backend/src/services/*`、`backend/src/index.js`）：

| 变量 | 必填 | 说明 |
|------|------|------|
| `DEEPSEEK_API_KEY` | AI 文本功能必填 | 缺失/为空时后端仍可正常启动，`/api/health` 和博客 CRUD 正常；`/api/blog/recommend`、`/api/blog/suggest-topics`、`/api/blog/generate`、`/api/blog/:id/regenerate` 返回 HTTP 503 和清晰的中文 JSON 错误，前端会显示错误提示而不是白屏。 |
| `DOUBAO_API_KEY` | 否（仅 AI 图片生成需要） | 缺失时 `/api/blog/:id/generate-image` 返回 HTTP 503 JSON 错误。 |
| `DOUBAO_BASE_URL` | 否 | 默认 `https://ark.cn-beijing.volces.com/api/v3` |
| `DOUBAO_MODEL` | 否 | 默认 `doubao-seedream-4-5-251128` |
| `AUTH_USERS` | 是（登录必需） | 登录用户列表，逗号分隔，每项格式 `<username>:scrypt:<saltHex>:<hashHex>`（用户名 `[A-Za-z0-9_.-]{1,64}`，16 字节随机盐、64 字节 scrypt 哈希，N=16384 r=8 p=1）。用 `node backend/scripts/hash-password.mjs <username>` 生成（从标准输入读取密码、不回显、不保存明文）。只写入服务器 `/opt/redbookgen/backend/.env`，不要提交真实值；模板占位符见 `backend/.env.example`。**每个用户名只能出现一次**：为已有用户更换密码时，必须**替换**该用户原有条目（不要追加同名条目）；重复用户名会使登录配置失效（fail-closed，启动日志只记录重复/无效条目数量，不记录值）。无效条目会被忽略并记录数量警告。 |
| `SESSION_SECRET` | 是（登录必需） | 签名会话 Cookie 的密钥，**至少 32 个字符**的长随机字符串（推荐 `openssl rand -base64 48`）。占位符（如 `replace-with-...`、`change-me...`）、低熵重复值（如全相同字符/短周期重复）会被拒绝并视为未配置（fail-closed）；日志不会输出该值。只放在服务器 `.env`；轮换后所有会话失效。 |
| `COOKIE_SECURE` | 否 | 默认 `false`（当前纯 HTTP）；启用 HTTPS 后设为 `true`，Cookie 才会带 `Secure`。HTTP 下设为 `true` 会导致浏览器不发送 Cookie、无法登录。 |
| `SESSION_TTL_DAYS` | 否 | 会话有效期（天），默认 `7`（Cookie `Max-Age=604800`）；有效范围 `0 < 值 <= 365`，无效或越界值回退为默认 `7`。 |
| `PORT` | 否 | 默认 `3001`（nginx 配置按 3001 代理，如改动需同步修改 nginx） |
| `HOST` | 否 | 生产 systemd 单元设置 `127.0.0.1`；不设置时沿用 Node 默认监听所有网卡（本地开发用） |

> 登录/会话说明：
> - 当 `AUTH_USERS` 或 `SESSION_SECRET` 缺失/无效时后端**默认拒绝**（fail-closed）：`/api/health` 仍返回 200，受保护接口返回 `401 {"error":"未登录"}`，`POST /api/auth/login` 返回 `503 {"error":"登录服务未配置"}`。因此上线登录功能前，必须先由 owner 在服务器 `backend/.env` 中写入真实的 `AUTH_USERS` 与 `SESSION_SECRET`（`.env.example` 中占位符/空值无效；`SESSION_SECRET` 必须 >=32 字符且非常见占位符/低熵重复值；`AUTH_USERS` 中重复用户名也会使登录 fail-closed）。
> - 会话保存在后端进程内存中；**每次后端重启/自动部署（`systemctl restart redbookgen-backend.service`）都会清空所有会话**，所有用户需要重新登录（前端会提示登录已过期）。修改 `AUTH_USERS` 或 `SESSION_SECRET` 也需要重启后端，同样会使现有会话失效。内存中的会话数和限流 IP 记录数量有上限（分别约 1000 / 5000），超出时淘汰最旧记录。
> - 当前为 HTTP-only：登录密码和会话 Cookie 在公网明文传输，属于已确认的 v1 风险；登录成功后 Cookie 为 `HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`（host-only，`COOKIE_SECURE=false` 时不带 `Secure`）。部署 HTTPS 后把 `COOKIE_SECURE=true` 写入服务器 `.env` 并重启后端即可，无需改代码。
> - 所有 `/api/blog/*`、`/api/reference-images`、`/data/images/*`、`/reference-images/*` 及未知 `/api/*` 均需要登录；仅 `/api/health`、`/` 前端静态资源和 `/api/auth/login` 公开。所有登录用户共享同一份数据（无按用户隔离）。导出的 HTML 通过浏览器访问受保护图片时也依赖当前登录 Cookie。
> - CSRF `Origin` 校验比较 `Origin` 的 host 与请求 `Host` 头（nginx 传 `Host $host`，不含端口）。生产请通过标准端口 80/443 访问；若未来在非标准端口反向代理，需保持 `Host` 与浏览器 `Origin` 的 host:port 一致，否则 POST/PUT/PATCH/DELETE 会返回 403。
> - 修改 `.env` 后执行 `sudo systemctl restart redbookgen-backend.service`。

> 注意：`skill.md` 已改为仓库内普通文件（以前是指向本机绝对路径的软链接，在新克隆的服务器上会失效）。后端 `loadSkillMd()` 从仓库根目录读取它。

## 环境要求与已实测环境

当前生产实例（由 coordinator 配置，已验证可用）的实际环境：

- Debian 13 trixie x86_64，systemd，nginx 1.26.3，git 2.47.3。
- Node.js **v20.19.2 + npm 9.2.0**，来自 Debian 13 apt 官方包 `nodejs` / `npm`（**不是** NodeSource）。
- 1 GB 内存 + 约 2.3 GB swap；`ufw` 已启用，仅放行 22/80/443（后端 3001 只监听 `127.0.0.1`）。
- 应用位于 `/opt/redbookgen`（属主 `redbook:redbook`）；`backend/.env` 由 `backend/.env.example` 创建（属主 `redbook`、权限 600；密钥为空时 AI 接口返回 503）。
- 初始部署已构建 `/opt/redbookgen/frontend/dist` 并通过 `/api/health` 检查；当前站点：http://149.28.189.138。

部署要求：

- Debian 13 x86_64，systemd，nginx。
- Node.js 20.x（Debian apt 官方包，已实测 v20.19.2）或 Node.js 22.x。仓库未声明 `engines`；Vite 5 要求 Node `^18 || >=20`，后端使用全局 `fetch`（Node >=18）。**直接使用 Debian apt 的 `nodejs` + `npm` 即可，无需 NodeSource**；仅当需要更新版本（如 Node 22）时才考虑下面的可选备选方案：
  ```bash
  # 可选备选方案（当前服务器未使用）：NodeSource Node 22
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  ```
- 其他工具：`git`、`npm`、`curl`、`util-linux`（`runuser` / `flock`，Debian 自带）。
- 防火墙：`ufw` 放行 22/80/443 即可（当前服务器已配置，`sudo ufw status` 可见 22/tcp、80/tcp、443/tcp ALLOW）；后端 3001 只监听 `127.0.0.1`，无需对公网开放。
- 内存/swap：1 GB 内存 + swap（当前服务器约 2.3 GB swap）足够构建；`deploy.sh` 为 Node 设置了 `NODE_OPTIONS=--max-old-space-size=512`。
- 构建不需要 C 编译器/Python 工具链：`npm ci` 会从 lockfile 安装预编译的 `@esbuild/linux-x64` 与 `@rollup/rollup-linux-x64-gnu`（不要给前端加 `--omit=optional`）。

## 首次安装（root 执行）

```bash
# 1. 安装系统软件（Debian 13 apt 实测：nodejs v20.19.2、npm 9.2.0、nginx 1.26.3、git 2.47.3）
sudo apt-get update
sudo apt-get install -y nginx git curl ca-certificates nodejs npm
node -v   # 实测 v20.19.2；若低于 v20 再考虑上面的 NodeSource 22 备选方案
npm -v    # 实测 9.2.0
# 若启用了 ufw，确认已放行 22/80/443（当前服务器已配置）：
# sudo ufw allow 22/tcp && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp

# 2. 创建专用用户与代码目录（若 coordinator 已创建 redbook 用户，可跳过 useradd）
sudo useradd --system --create-home --home-dir /home/redbook --shell /usr/sbin/nologin redbook
sudo install -d -o redbook -g redbook -m 755 /opt/redbookgen

# 3. 克隆代码（以 redbook 用户执行，保证目录属主正确）
sudo -u redbook git clone https://github.com/lsr-flying/redbookgen.git /opt/redbookgen
# 若已经以 root 克隆过，修正属主即可（之后 deploy.sh 都以 redbook 身份操作仓库）：
# sudo chown -R redbook:redbook /opt/redbookgen

# 4. 配置密钥文件（只存在服务器上，不会进 git）
sudo -u redbook cp /opt/redbookgen/backend/.env.example /opt/redbookgen/backend/.env
sudo -u redbook chmod 600 /opt/redbookgen/backend/.env
sudo -u redbook nano /opt/redbookgen/backend/.env
# 在 /opt/redbookgen/backend/.env 中填写：
#   AUTH_USERS=superpower:scrypt:<saltHex>:<hashHex>   # 用 helper 生成，占位符无效；同一用户名只保留一条
#   SESSION_SECRET=<openssl rand -base64 48 的输出>     # 至少 32 字符，占位符/低熵值无效
#   COOKIE_SECURE=false       # HTTP 阶段保持 false；HTTPS 后改 true
#   DEEPSEEK_API_KEY=sk-...
#   DOUBAO_API_KEY=...        # 可选，AI 图片生成需要
# 生成密码哈希（密码从标准输入读取、不回显、不落盘；添加新用户可追加其条目，
# 但为已有用户换密码时必须替换原有条目，不要追加重复用户名）：
#   cd /opt/redbookgen && sudo -u redbook node backend/scripts/hash-password.mjs superpower
# 改完 .env 后重启后端：sudo systemctl restart redbookgen-backend.service

# 5. 安装 systemd 单元
sudo cp /opt/redbookgen/deploy/redbookgen-backend.service /etc/systemd/system/
sudo cp /opt/redbookgen/deploy/redbookgen-autodeploy.service /etc/systemd/system/
sudo cp /opt/redbookgen/deploy/redbookgen-autodeploy.timer /etc/systemd/system/
sudo chmod +x /opt/redbookgen/deploy/deploy.sh /opt/redbookgen/deploy/autodeploy.sh
sudo systemctl daemon-reload
sudo systemctl enable --now redbookgen-backend.service
sudo systemctl enable --now redbookgen-autodeploy.timer

# 6. 安装 nginx 站点配置
sudo cp /opt/redbookgen/deploy/nginx-redbookgen.conf /etc/nginx/sites-available/redbookgen
sudo ln -sf /etc/nginx/sites-available/redbookgen /etc/nginx/sites-enabled/redbookgen
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# 7. 首次构建 + 启动（也可以等一分钟让 timer 自动完成首次构建）
sudo /opt/redbookgen/deploy/deploy.sh
```

后端服务单元的关键配置：

- `User=redbook` / `Group=redbook`
- `WorkingDirectory=/opt/redbookgen/backend`
- `EnvironmentFile=-/opt/redbookgen/backend/.env`（`-` 表示文件不存在时也允许启动；后端自身也会用 `dotenv/config` 读取 `backend/.env`）
- `Environment=HOST=127.0.0.1`、`Environment=NODE_ENV=production`
- `ExecStart=/usr/bin/node src/index.js`
- `Restart=on-failure`

> 说明：`deploy.sh`、`autodeploy.sh` 需要以 root 运行（systemd 的 autodeploy 单元即 `User=root`）；仓库内的 `git`/`npm` 命令会通过 `runuser -u redbook` 以 `redbook` 身份执行，所以仓库内新生成的文件仍归 `redbook` 所有，也避免了 root 执行 git 时的 dubious ownership 错误。

## 验证

```bash
# 后端健康检查（直连与经 nginx）
curl -s http://127.0.0.1:3001/api/health
curl -s http://127.0.0.1/api/health

# 首页应返回前端 index.html
curl -I http://127.0.0.1/

# 从公网验证（当前实例）
curl -s http://149.28.189.138/api/health
curl -I http://149.28.189.138/

# 未配置 DEEPSEEK_API_KEY 时，AI 接口返回 503 JSON 错误（不会崩溃）
curl -i -X POST http://127.0.0.1:3001/api/blog/recommend \
  -H 'Content-Type: application/json' -d '{"prompt":"test"}'

# 服务状态与自动部署定时器
sudo systemctl status redbookgen-backend.service
sudo systemctl list-timers redbookgen-autodeploy.timer
```

## 自动部署工作方式

`redbookgen-autodeploy.timer` 每分钟触发一次 `redbookgen-autodeploy.service`（root 运行 `/opt/redbookgen/deploy/autodeploy.sh`）：

1. `autodeploy.sh` 以 `redbook` 身份执行 `git fetch --prune origin main`，比较本地 `HEAD` 与 `origin/main`。
2. 若两者相同且 `frontend/dist/index.html`、`backend/node_modules` 都存在：**静默退出**，不写日志。
3. 若有新提交（或首次部署缺少构建产物/后端依赖）：调用 `deploy.sh`（有并发锁 `flock`，与手动部署互斥）。
4. `deploy.sh` 依次执行：
   - `git fetch origin main`
   - `git checkout -f -B main origin/main` + `git reset --hard origin/main`（不执行 `git clean`，保留 `backend/.env` 和 `backend/src/data/*`）
   - `npm --prefix backend ci --no-audit --no-fund`
   - `npm --prefix frontend ci --no-audit --no-fund` 与 `npm --prefix frontend run build`
   - `systemctl restart redbookgen-backend.service`
   - 轮询 `http://127.0.0.1:3001/api/health`（最多 15 秒）并记录结果
   - 全过程写入 `/var/log/redbookgen-deploy.log`

因此以后只需要把提交推到 GitHub `origin/main`，服务器最多约 1 分钟内自动构建并重启，无需 GitHub secrets 或 webhook。前端是 nginx 直接读取磁盘上的 `frontend/dist`，构建完成后立即生效，无需 reload nginx。

### 手动部署

```bash
sudo /opt/redbookgen/deploy/deploy.sh
```

手动执行会无条件重新安装依赖、构建前端并重启后端（即使 `HEAD` 已是最新）。如果只想在确有新提交时部署：

```bash
sudo /opt/redbookgen/deploy/deploy.sh --if-changed
```

### 日志

```bash
tail -f /var/log/redbookgen-deploy.log                 # 部署 / 自动部署日志
journalctl -u redbookgen-backend -f                     # 后端 stdout/stderr
journalctl -u redbookgen-autodeploy.service -n 50       # 定时任务单次运行日志
tail -f /var/log/nginx/redbookgen.access.log /var/log/nginx/redbookgen.error.log
```

## 密钥与数据

- 真实密钥只放在服务器 `/opt/redbookgen/backend/.env`（权限 600，属主 `redbook`），不要提交到仓库。`.gitignore` 已忽略 `backend/.env*`（仅保留 `backend/.env.example` 模板）。
- 修改 `.env` 后执行 `sudo systemctl restart redbookgen-backend.service` 生效。
- 应用启动不依赖 `DEEPSEEK_API_KEY`：缺省时页面可打开、已有博客可读写；只有调用 AI 接口时返回明确的 503 JSON 错误。
- 数据位于 `/opt/redbookgen/backend/src/data/`（JSON + `images/`），已 gitignore，`git reset --hard` 不会删除未跟踪/被忽略文件，所以部署后会保留。备份示例：

  ```bash
  sudo tar czf /root/redbookgen-data-$(date +%F).tar.gz -C /opt/redbookgen/backend/src data
  ```

## 后续绑定域名 + HTTPS（Let's Encrypt）

1. 在域名 DNS 添加 A 记录指向服务器公网 IP，等待解析生效。
2. 把 nginx 配置中的 `server_name _;` 改成你的域名，例如 `server_name example.com;`（改仓库里的 `deploy/nginx-redbookgen.conf` 后重新复制到 `/etc/nginx/sites-available/redbookgen`，并 reload；自动部署不会覆盖 `/etc/nginx/` 下的文件）。
3. 安装 certbot 并签发证书：

   ```bash
   sudo apt-get install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d example.com -d www.example.com
   ```

   certbot 会自动写入 443 server 块并配置 HTTP→HTTPS 跳转（按提示选择 redirect 即可），也会修改 `/etc/nginx/sites-available/redbookgen`。
4. 验证自动续期：

   ```bash
   sudo systemctl list-timers | grep certbot
   sudo certbot renew --dry-run
   ```

5. 防火墙/云安全组只需放行 22、80、443（当前服务器已启用 ufw 并放行，可用 `sudo ufw status` 确认）；后端 3001 只监听 `127.0.0.1`，无需对公网开放。

> 若以后重新从仓库复制 nginx 配置覆盖 `/etc/nginx/sites-available/redbookgen`，会丢掉 certbot 写入的 443 配置；届时应先手工把证书路径合入仓库配置，或复制后重新执行 `sudo certbot --nginx -d <domain>`。

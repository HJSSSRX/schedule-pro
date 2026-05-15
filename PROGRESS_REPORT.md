# SmartRoster 项目进度报告

> 更新时间: 2026-05-12

---

## 一、项目概述

| 项目 | 内容 |
|------|------|
| 项目名 | SmartRoster 智能排班协作平台 |
| 定位 | 面向国内高校社团/小团队的排班、打卡、统计一站式工具 |
| 仓库路径 | `e:\项目\schedule-pro\` |
| 开发者 | 1 人独立开发 |

---

## 二、技术架构

| 层级 | 技术选型 | 说明 |
|------|----------|------|
| 框架 | Next.js 14 (App Router) | 全栈 React，SSR/API 一体 |
| 语言 | TypeScript 5.x | 严格模式 |
| UI | TailwindCSS 3.x + shadcn/ui (Zinc dark) | 无 Google Fonts，使用系统字体 |
| 图标 | Lucide React | |
| ORM | Drizzle ORM | `drizzle-orm` + `drizzle-kit` |
| 数据库 | SQLite via `@libsql/client` | 文件: `data/schedule-pro.db` |
| 认证 | 自实现 JWT | Web Crypto HMAC-SHA256，**不用** NextAuth / jose |
| 密码 | bcryptjs | |
| 部署 (计划) | 腾讯云轻量 (香港) + PM2 + Nginx + Let's Encrypt | 尚未执行 |

### 重要约束 (勿违反)

- **禁用 `jose`**：JWT 签发/验证使用 `src/lib/auth.ts` 中的纯 Web Crypto 实现
- **禁用 `better-sqlite3`**：统一使用 `@libsql/client`
- **禁用 Google Fonts**：全部使用系统字体栈
- **禁用 NextAuth**：自实现认证

---

## 三、数据库 Schema (10 张表)

已在 `src/db/schema.ts` 中定义，迁移文件在 `drizzle/` 目录。

| 表名 | 用途 | 状态 |
|------|------|------|
| `users` | 用户 (username, role, password_hash) | ✅ 已使用 |
| `teams` | 团队 (name, invite_code) | ✅ 已使用 |
| `team_members` | 团队成员关系 (teamId, userId, role) | ✅ 已使用 |
| `schedule_templates` | 排班模板 (daysConfig, periodsConfig, constraints) | ✅ 已使用 |
| `availability` | 成员空闲偏好 (userId, templateId, weekYear, dayIndex, periodIndex, preference) | ✅ 已使用 |
| `schedules` | 排班结果 (templateId, weekYear, status) | ✅ 已使用 |
| `schedule_slots` | 排班槽位 (scheduleId, userId, dayIndex, periodIndex) | ✅ 已使用 |
| `checkins` | 打卡记录 (slotId, userId, checkedAt) | ✅ 已使用 |
| `duty_stats` | 值班统计 (userId, teamId, totalCount) | ✅ 已使用 |
| `swap_requests` | 换班申请 (fromSlotId, toSlotId, status...) | ⚠️ 仅定义 Schema，未实现 API/UI |

---

## 四、已完成功能 (Step 1–9)

### Step 1: 项目骨架 ✅

- Next.js 14 + TypeScript + TailwindCSS + shadcn/ui 初始化
- `package.json` 脚本: `dev`, `build`, `start`, `lint`, `db:generate`, `db:migrate`, `db:studio`

### Step 2: 数据库 ✅

- 10 张表 Drizzle schema + 索引
- `npm run db:generate` + `npm run db:migrate` 生成迁移

### Step 3: 认证 ✅

- `POST /api/auth/login` — 登录，签发 HttpOnly Cookie JWT
- `POST /api/auth/logout` — 登出
- `GET /api/auth/me` — 获取当前用户
- `POST /api/setup` — 首次初始化管理员 (users 表为空时可用)
- `src/middleware.ts` — 路由保护 + RBAC (admin 路径限制)

### Step 4: 登录/初始化/仪表盘 UI ✅

- `/login` — 登录页 (居中卡片)
- `/setup` — 初始化页
- `/dashboard` — 成员仪表盘

### Step 5: 成员管理 ✅

- `GET /api/users` — 列出团队成员
- `POST /api/users` — 创建用户
- `GET/PUT/DELETE /api/users/[id]` — 用户 CRUD
- `/admin/users` — 管理员成员管理页面

### Step 6: 排班模板管理 ✅

- `GET/POST /api/templates` — 模板列表 / 创建
- `GET/PUT/DELETE /api/templates/[id]` — 模板 CRUD
- `/admin/templates` — 管理员模板管理页面

### Step 7: 空闲填报 ✅

- `GET /api/availability` — 获取成员空闲状态
- `PUT /api/availability` — 批量更新空闲状态
- `/dashboard` — 集成空闲填报网格 (天×时段，三级偏好)

### Step 8: 排班生成 ✅

- `src/lib/schedule-algorithm.ts` — 均衡分配算法 (基于空闲偏好 + 历史次数 + 本周次数)
- `GET/POST /api/schedule` — 查询 / 生成排班
- `PUT /api/schedule/confirm` — 确认排班 (累计 duty_stats)
- `/admin/schedule` — 管理员排班生成/预览/确认页面

### Step 9: 打卡与统计 ✅

- `GET /api/checkin?scheduleId=X` — 查看打卡状态
- `POST /api/checkin` — 打卡
- `GET /api/stats` — 团队值班统计
- `/dashboard` — "我的排班"卡片 + 打卡按钮
- `/admin/stats` — 值班次数柱状统计页 (纯 CSS 实现，无图表库)

---

## 五、已实现的文件清单 (35 个源文件)

```
src/
├── app/
│   ├── layout.tsx, page.tsx, globals.css
│   ├── login/page.tsx
│   ├── setup/page.tsx
│   ├── dashboard/page.tsx
│   ├── admin/
│   │   ├── schedule/page.tsx
│   │   ├── stats/page.tsx
│   │   ├── templates/page.tsx
│   │   └── users/page.tsx
│   └── api/
│       ├── auth/login|logout|me/route.ts
│       ├── setup/route.ts
│       ├── users/route.ts, users/[id]/route.ts
│       ├── templates/route.ts, templates/[id]/route.ts
│       ├── availability/route.ts
│       ├── schedule/route.ts, schedule/confirm/route.ts
│       ├── checkin/route.ts
│       └── stats/route.ts
├── components/ui/
│   ├── button.tsx, card.tsx, input.tsx, label.tsx
├── db/
│   ├── index.ts, schema.ts
├── lib/
│   ├── auth.ts, utils.ts, api.ts, request.ts
│   └── schedule-algorithm.ts
└── middleware.ts
```

---

## 六、Git 提交历史

| 提交哈希 | 信息 |
|----------|------|
| `2731342` | `chore: project skeleton` |
| `4668c2d` | `feat: add SQLite/libSQL database schema and migrations` |
| `f01c6da` | `feat: add setup and JWT authentication APIs` |
| `c0ecc65` | `feat: add login setup and dashboard UI` |
| `a42ef73` | `feat: add member management API and admin UI` |
| `c7f78a3` | `feat: add schedule template management` |
| `aad2b9c` | `feat: add availability submission flow` |
| `14f7250` | `feat: add schedule generation workflow` |
| `c3995a0` | `feat: add checkin and duty stats` |

---

## 七、未完成功能

### Step 10: 换班功能 🔴 未实现

- **Schema 已就绪**: `swap_requests` 表已定义
- **需要实现**:
  - `POST /api/swap` — 发起换班
  - `GET /api/swap` — 查看换班请求
  - `PUT /api/swap/[id]` — 接受/拒绝/审批
  - `DELETE /api/swap/[id]` — 取消
  - `/dashboard` 中增加换班入口
  - 可选: 独立的换班管理页面

### Step 11: 部署 🔴 未实现

- 腾讯云轻量服务器 (香港) 环境搭建
- Node.js 20 + PM2 + Nginx + Let's Encrypt
- `.env.local` 生产环境配置
- 域名购买与绑定

### Step 12: PWA + 通知 (可选) 🔴 未实现

- `manifest.json` + Service Worker
- Webhook 推送通知

### 其他增强 (非必要但 IMPLEMENTATION.md 提到的)

| 功能 | 说明 | 优先级 |
|------|------|--------|
| 排班导出 | `GET /api/schedule/export` (CSV) | 低 |
| 团队管理 API | `POST /api/teams`, 邀请码加入等 | 中 |
| Dashboard 布局 | 导航栏 + 侧边栏 (当前是简单单页) | 中 |
| 排班日历视图 | `/dashboard/calendar` | 低 |
| 个人统计页 | `/dashboard/stats` | 低 |
| 移动端适配 | 响应式断点、底部 Tab 栏 | 中 |
| Recharts 图表 | 当前统计页用纯 CSS 柱状图 | 低 |

---

## 八、本地开发要点

```bash
# 安装依赖
npm install

# 初始化数据库 (首次)
npm run db:generate
npm run db:migrate

# 启动开发服务器
npm run dev

# 首次访问 /setup 创建管理员
# 后续访问 /login 登录 (admin / admin123456)
```

### 注意事项

1. `.env.local` 必须存在且包含 `JWT_SECRET`, `DATABASE_URL`, `DATABASE_PATH`
2. `npm run build` 后需要重启 dev server (旧进程可能误用 `.next` 产物)
3. 数据库文件 `data/schedule-pro.db` 被 .gitignore 忽略
4. 如果端口占用，用 `npm run dev -- -p <新端口>` 换端口

---

*报告生成时间: 2026-05-12*

# SmartRoster AI Agent 交接指南

> 本文档是写给接手开发的 AI Agent 的执行手册。
> 请严格按照本文档的约束和步骤操作，不要引入未列出的依赖或改变已有架构。

---

## 一、项目背景与当前状态

SmartRoster 是一个面向高校社团/小团队的智能排班协作平台，基于 Next.js 14 全栈开发。

**已完成 (Step 1–9)**：项目骨架、数据库、认证、登录 UI、成员管理、模板管理、空闲填报、排班生成、打卡统计。

**待完成**：换班功能 (Step 10)、部署 (Step 11)、以及 UI 增强。

详细进度见同目录的 `PROGRESS_REPORT.md`。

---

## 二、硬性约束 (必须遵守)

| 约束 | 说明 |
|------|------|
| 禁用 `jose` | JWT 用 Web Crypto HMAC-SHA256，实现在 `src/lib/auth.ts` |
| 禁用 `better-sqlite3` | 统一使用 `@libsql/client` |
| 禁用 Google Fonts | 使用系统字体栈 |
| 禁用 NextAuth | 自实现认证 |
| API 返回格式 | `{ ok: true, data }` 或 `{ ok: false, error: "..." }` + 正确 HTTP status |
| 代码注释 | 保持英文 |
| 对话语言 | 使用简体中文 |
| 不做推测性设计 | 只实现被要求的功能 |

---

## 三、技术栈速查

```
框架:    Next.js 14 (App Router) + TypeScript 5.x
样式:    TailwindCSS 3.x (tailwind-merge + clsx)
组件:    shadcn/ui 风格 (Zinc 主题 dark mode)
图标:    lucide-react
ORM:     drizzle-orm + drizzle-kit
数据库:  SQLite via @libsql/client (文件: data/schedule-pro.db)
认证:    自实现 JWT (Web Crypto HMAC-SHA256) + HttpOnly Cookie
密码:    bcryptjs
```

---

## 四、项目结构

```
e:\项目\schedule-pro\
├── package.json
├── next.config.mjs
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── drizzle.config.ts
├── .env.local              # 本地环境变量 (不提交)
├── IMPLEMENTATION.md        # 完整技术设计文档
├── PROGRESS_REPORT.md       # 进度报告
├── drizzle/                 # Drizzle 迁移文件
└── src/
    ├── middleware.ts         # 路由保护 + RBAC
    ├── db/
    │   ├── schema.ts        # 10 张表的 Drizzle 定义 (唯一真相源)
    │   └── index.ts         # 数据库连接
    ├── lib/
    │   ├── auth.ts          # JWT signToken / verifyToken
    │   ├── utils.ts         # cn() 工具
    │   ├── api.ts           # API 辅助函数
    │   ├── request.ts       # 请求工具
    │   └── schedule-algorithm.ts  # 均衡排班算法
    ├── components/ui/       # shadcn/ui 组件 (button, card, input, label)
    └── app/
        ├── layout.tsx, page.tsx, globals.css
        ├── login/page.tsx
        ├── setup/page.tsx
        ├── dashboard/page.tsx
        ├── admin/
        │   ├── schedule/page.tsx
        │   ├── stats/page.tsx
        │   ├── templates/page.tsx
        │   └── users/page.tsx
        └── api/
            ├── auth/login|logout|me/route.ts
            ├── setup/route.ts
            ├── users/route.ts, users/[id]/route.ts
            ├── templates/route.ts, templates/[id]/route.ts
            ├── availability/route.ts
            ├── schedule/route.ts, schedule/confirm/route.ts
            ├── checkin/route.ts
            └── stats/route.ts
```

---

## 五、环境变量

`.env.local` 文件内容 (被 .gitignore 忽略):

```
JWT_SECRET=local-dev-secret-32chars-minimum!!
DATABASE_URL=file:data/schedule-pro.db
DATABASE_PATH=data/schedule-pro.db
```

---

## 六、本地开发命令

```bash
# 安装依赖
npm install

# 数据库迁移 (首次 或 schema 变更后)
npm run db:generate
npm run db:migrate

# 开发服务器
npm run dev
# 如果端口冲突: npm run dev -- -p 3006

# 类型检查 + 构建
npm run build

# 首次使用: 访问 /setup 创建管理员
# 后续: /login 登录 (admin / admin123456)
```

### ⚠️ 已知坑

1. **`npm run build` 后 dev server 会出问题**：build 产物会覆盖 `.next` 目录。解决方法：停掉旧 dev server，在新端口重新 `npm run dev -- -p <新端口>`。
2. **`.env.local` 丢失会导致 500 错误**：JWT_SECRET 未定义。确保文件存在。

---

## 七、认证机制详解

- 登录: `POST /api/auth/login` → bcrypt 验证 → JWT 签发 (7天有效) → Set-Cookie: token=<jwt>; HttpOnly
- 中间件 `src/middleware.ts`: 读取 cookie `token` → verifyToken → 在 headers 中注入 `x-user-id` 和 `x-user-role`
- API 中获取用户: `request.headers.get('x-user-id')` 和 `request.headers.get('x-user-role')`
- 角色: `super_admin` / `admin` / `member`
- 管理员路径 `/admin/*` 仅允许 `super_admin` 和 `admin`

---

## 八、数据库 Schema 概要

10 张表定义在 `src/db/schema.ts`：

| 表名 | 关键字段 | 与 API 的对应 |
|------|----------|---------------|
| `users` | id, username, passwordHash, displayName, role | `/api/users`, `/api/auth/*` |
| `teams` | id, name, inviteCode, createdBy | 尚无独立 API |
| `team_members` | teamId, userId, role | 通过 users API 间接使用 |
| `schedule_templates` | teamId, name, daysConfig(JSON), periodsConfig(JSON), constraints(JSON), algorithm | `/api/templates` |
| `availability` | userId, templateId, weekYear, dayIndex, periodIndex, preference(1/2/3) | `/api/availability` |
| `schedules` | templateId, weekYear, status(draft/published/confirmed) | `/api/schedule` |
| `schedule_slots` | scheduleId, userId, dayIndex, periodIndex | `/api/schedule` |
| `checkins` | slotId, userId, checkedAt | `/api/checkin` |
| `duty_stats` | userId, teamId, totalCount | `/api/stats` |
| `swap_requests` | fromSlotId, requesterId, toSlotId, accepterId, status, reason | **尚未实现 API** |

### JSON 字段格式

- `daysConfig`: `[{"index":0,"label":"周一"},{"index":1,"label":"周二"},...]`
- `periodsConfig`: `[{"index":0,"label":"第一节大课","startTime":"08:00","endTime":"09:40"},...]`
- `constraints`: `{"maxPerDay":2,"maxPerWeek":10}`

---

## 九、待实现任务

### Task 1: 换班功能 (Step 10)

**优先级: 高**

Schema `swap_requests` 已定义，需要实现 API 和 UI。

#### 1.1 API 路由

创建 `src/app/api/swap/route.ts`:

```
POST /api/swap
  请求体: { fromSlotId: number, toSlotId?: number, reason?: string }
  逻辑:
    1. 验证 fromSlotId 对应的 slot 属于当前用户
    2. 验证所在 schedule 状态为 confirmed
    3. 如果提供 toSlotId，验证它属于另一个用户
    4. 创建 swap_requests 记录 (status=pending)
  权限: 已登录成员

GET /api/swap?status=pending
  逻辑:
    - member: 返回自己发起的 + 需要自己接受的换班请求
    - admin: 返回团队所有换班请求
  返回: 换班请求列表，join users 表获取 displayName
  权限: 已登录
```

创建 `src/app/api/swap/[id]/route.ts`:

```
PUT /api/swap/[id]
  请求体: { action: 'accept' | 'reject' | 'approve' }
  逻辑:
    - accept: 被换班目标接受 → status=accepted
    - approve: admin 审批 → status=approved → 实际交换 schedule_slots 中的 userId
    - reject: 拒绝 → status=rejected
  权限: accept=目标用户, approve=admin, reject=相关方

DELETE /api/swap/[id]
  逻辑: 取消自己发起的 pending 请求 → status=cancelled
  权限: 发起者
```

#### 1.2 UI

在 `/dashboard/page.tsx` 增加换班入口:
- 在"我的排班"卡片中，每个已分配的 slot 旁边加"申请换班"按钮
- 增加"换班请求"区域，显示待处理的换班请求，可接受/拒绝

可选: 创建 `/admin/swap/page.tsx` 管理员审批页面。

#### 1.3 验证步骤

```
1. npm run build → 无 TypeScript 错误
2. 启动 dev server
3. 用 API 验证:
   - 登录 admin → 创建排班 → 确认
   - 登录 member → 发起换班 → 查看换班列表
   - 登录另一 member → 接受换班
   - 登录 admin → 审批换班 → 确认 slot 已交换
```

---

### Task 2: UI 增强 (可选)

**优先级: 中**

当前 UI 是功能性的但比较简陋。以下是可选增强:

| 增强项 | 说明 |
|--------|------|
| Dashboard 布局 | 添加顶部导航栏 (Logo + 团队名 + 用户下拉菜单) |
| 响应式适配 | 移动端: 排班表改为卡片列表，空闲填报改为 Tab + 纵向列表 |
| 排班日历视图 | `/dashboard/calendar` 页面 |
| Recharts 图表 | 替换 `/admin/stats` 的纯 CSS 柱状图为 Recharts |
| 排班导出 | `GET /api/schedule/export?format=csv&scheduleId=X` 下载 CSV |
| 团队管理 | `POST /api/teams`、邀请码加入流程 |

如果要安装 Recharts:
```bash
npm install recharts
```
注意: 当前 `package.json` 中未包含 recharts。

---

### Task 3: 部署 (Step 11)

**优先级: 高 (功能完成后)**

目标: 腾讯云轻量应用服务器 (香港区)，Ubuntu 22.04。

#### 3.1 服务器初始化

```bash
# SSH 登录服务器后:

# 安装 Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 安装 PM2
sudo npm install -g pm2

# 安装 Nginx
sudo apt-get install -y nginx

# 安装 Certbot
sudo apt-get install -y certbot python3-certbot-nginx
```

#### 3.2 部署项目

```bash
# 拉取代码
git clone <repo-url> /home/ubuntu/schedule-pro
cd /home/ubuntu/schedule-pro

# 创建 .env.local (生产配置)
cat > .env.local << 'EOF'
JWT_SECRET=<生成一个至少32字符的随机字符串>
DATABASE_URL=file:data/schedule-pro.db
DATABASE_PATH=data/schedule-pro.db
EOF

# 安装依赖并构建
npm install
npm run db:generate
npm run db:migrate
npm run build

# PM2 启动
pm2 start npm --name schedule-pro -- start
pm2 save
pm2 startup
```

#### 3.3 Nginx 配置

```nginx
server {
    listen 80;
    server_name <你的域名>;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
# HTTPS
sudo certbot --nginx -d <你的域名>
```

#### 3.4 后续更新流程

```bash
cd /home/ubuntu/schedule-pro
git pull
npm install
npm run db:migrate
npm run build
pm2 restart schedule-pro
```

---

## 十、API 完整参考

### 已实现的 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/setup` | 首次初始化管理员 | 公开 (仅 users 表为空时) |
| POST | `/api/auth/login` | 登录 | 公开 |
| POST | `/api/auth/logout` | 登出 | 已登录 |
| GET | `/api/auth/me` | 当前用户信息 | 已登录 |
| GET | `/api/users` | 列出团队成员 | admin |
| POST | `/api/users` | 创建用户 | admin |
| GET | `/api/users/[id]` | 用户详情 | admin 或自己 |
| PUT | `/api/users/[id]` | 修改用户 | admin 或自己 |
| DELETE | `/api/users/[id]` | 删除用户 | admin |
| GET | `/api/templates` | 列出模板 | 已登录 |
| POST | `/api/templates` | 创建模板 | admin |
| PUT | `/api/templates/[id]` | 修改模板 | admin |
| DELETE | `/api/templates/[id]` | 删除模板 | admin |
| GET | `/api/availability?templateId=X&weekYear=Y` | 获取空闲状态 | 已登录 |
| PUT | `/api/availability` | 批量更新空闲 | 已登录 |
| GET | `/api/schedule?templateId=X&weekYear=Y` | 查看排班 | 已登录 |
| POST | `/api/schedule` | 生成排班 | admin |
| PUT | `/api/schedule/confirm` | 确认排班 | admin |
| GET | `/api/checkin?scheduleId=X` | 查看打卡状态 | 已登录 |
| POST | `/api/checkin` | 打卡 | 已登录 (自己的 slot) |
| GET | `/api/stats` | 团队值班统计 | admin |

### 待实现的 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/swap` | 发起换班 | 已登录 |
| GET | `/api/swap` | 查看换班列表 | 已登录 |
| PUT | `/api/swap/[id]` | 接受/拒绝/审批 | 对应角色 |
| DELETE | `/api/swap/[id]` | 取消换班 | 发起者 |
| GET | `/api/schedule/export` | 导出排班 (CSV) | 已登录 |
| POST | `/api/teams` | 创建团队 | 已登录 |
| POST | `/api/teams/[id]/invite` | 生成邀请码 | admin |
| POST | `/api/teams/[id]/members` | 通过邀请码加入 | 已登录 |

---

## 十一、排班算法说明

文件: `src/lib/schedule-algorithm.ts`

算法名称: `balanced` (均衡分配)

```
输入: members[], availability[][], dutyStats{}, constraints{}
流程:
  1. 收集所有待分配槽位 (day × period)
  2. 按可用人数升序排序 (稀缺时段优先)
  3. 对每个槽位:
     a. 筛选可用成员 (preference >= 2 且未违反硬约束)
     b. 计算评分: score = 历史次数 + 本周次数 - (preference - 2) × 0.5
     c. 选 score 最低者
  4. 返回排班结果

硬约束: maxPerDay, maxPerWeek
```

---

## 十二、编码规范

1. **API 文件模式**: `src/app/api/<name>/route.ts`，导出 `GET`/`POST`/`PUT`/`DELETE` 函数
2. **页面文件模式**: `src/app/<path>/page.tsx`，`'use client'` 标记客户端组件
3. **数据库操作**: 统一使用 `import { db } from '@/db'` + Drizzle query builder
4. **获取当前用户**: `const userId = Number(request.headers.get('x-user-id'))`
5. **获取当前团队**: `const teamId = Number(request.cookies.get('current_team_id')?.value || '1')`
6. **错误返回**: `NextResponse.json({ ok: false, error: '...' }, { status: 4xx })`
7. **成功返回**: `NextResponse.json({ ok: true, data: ... })`
8. **新增 shadcn/ui 组件**: `npx shadcn-ui@latest add <component-name>`

---

*交接文档版本: v1.0*
*生成时间: 2026-05-12*

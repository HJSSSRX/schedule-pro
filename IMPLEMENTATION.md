# SmartRoster 实现指南

> **本文档是给 AI / 开发者看的技术实现手册。**
> 读完本文档后，你应该能从零搭建出完整可运行的项目。

---

## 0. 项目状态

- [x] 项目介绍文档 (`项目介绍.md`)
- [ ] 项目代码实现（本文档指导的内容）
- **部署方案**: Cloudflare Pages + D1
- **项目路径**: `e:\项目\schedule-pro\`

---

## 1. 技术栈

| 层级 | 技术 | 版本 | 说明 |
|------|------|------|------|
| 运行时 | Node.js | 20+ | 本地已有 v24 |
| 框架 | Next.js | 14.x (App Router) | `@cloudflare/next-on-pages` 适配 |
| 语言 | TypeScript | 5.x | 严格模式 |
| 样式 | TailwindCSS | 3.x | + `tailwind-merge` + `clsx` |
| UI 组件 | shadcn/ui | latest | 按需安装组件，不要全装 |
| 图标 | Lucide React | latest | |
| 图表 | Recharts | 2.x | 数据看板用 |
| ORM | Drizzle ORM | latest | `drizzle-orm` + `drizzle-kit` |
| 数据库 | Cloudflare D1 | — | SQLite 兼容 |
| 认证 | 自实现 JWT | — | `jose` 库，不用 NextAuth |
| 密码 | bcryptjs | latest | 纯 JS 实现，兼容 Edge Runtime |
| 部署 | Cloudflare Pages | — | `@cloudflare/next-on-pages` |
| 包管理 | npm | 11+ | |

### 为什么不用 Prisma？

Prisma 不支持 Cloudflare D1。Drizzle ORM 原生支持 D1，且类型推导更好。

### 为什么不用 NextAuth？

NextAuth 在 Cloudflare Edge Runtime 上兼容性差。自实现 JWT 更轻量、更可控。

---

## 2. 项目结构

```
e:\项目\schedule-pro\
├── package.json
├── next.config.mjs
├── wrangler.toml              # Cloudflare D1/Pages 配置
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── drizzle.config.ts          # Drizzle ORM 配置
├── .gitignore
├── .dev.vars                  # 本地开发环境变量 (不提交)
├── README.md
├── 项目介绍.md                 # 比赛用介绍文档
├── IMPLEMENTATION.md          # 本文件
│
├── drizzle/                   # Drizzle 迁移文件 (自动生成)
│   └── 0000_initial.sql
│
├── public/
│   ├── manifest.json          # PWA manifest
│   └── icons/                 # PWA 图标
│
└── src/
    ├── app/
    │   ├── layout.tsx         # 根布局 (字体、全局样式)
    │   ├── page.tsx           # 首页 → 重定向到 /login 或 /dashboard
    │   ├── globals.css        # TailwindCSS 入口 + shadcn 变量
    │   │
    │   ├── login/
    │   │   └── page.tsx       # 登录页
    │   │
    │   ├── dashboard/
    │   │   ├── layout.tsx     # Dashboard 布局 (导航栏 + 侧边栏)
    │   │   ├── page.tsx       # 成员首页: 本周排班 + 我的空闲填报
    │   │   ├── calendar/
    │   │   │   └── page.tsx   # 排班日历视图
    │   │   ├── swap/
    │   │   │   └── page.tsx   # 换班申请
    │   │   └── stats/
    │   │       └── page.tsx   # 个人统计
    │   │
    │   ├── admin/
    │   │   ├── layout.tsx     # Admin 布局 (权限校验)
    │   │   ├── page.tsx       # 管理员首页: 排班操作面板
    │   │   ├── users/
    │   │   │   └── page.tsx   # 成员管理 (增删改)
    │   │   ├── templates/
    │   │   │   └── page.tsx   # 排班模板管理
    │   │   ├── schedule/
    │   │   │   └── page.tsx   # 生成/微调/确认排班
    │   │   └── analytics/
    │   │       └── page.tsx   # 数据看板
    │   │
    │   └── api/
    │       ├── auth/
    │       │   ├── login/route.ts
    │       │   ├── logout/route.ts
    │       │   └── me/route.ts
    │       ├── users/
    │       │   └── route.ts        # GET(列表) / POST(创建)
    │       ├── users/[id]/
    │       │   └── route.ts        # GET / PUT / DELETE
    │       ├── teams/
    │       │   ├── route.ts
    │       │   └── [id]/
    │       │       ├── route.ts
    │       │       ├── members/route.ts
    │       │       └── invite/route.ts
    │       ├── templates/
    │       │   ├── route.ts
    │       │   └── [id]/route.ts
    │       ├── availability/
    │       │   └── route.ts        # GET / PUT (批量更新)
    │       ├── schedule/
    │       │   ├── route.ts        # GET(查询) / POST(生成)
    │       │   ├── confirm/route.ts
    │       │   └── export/route.ts
    │       ├── checkin/
    │       │   └── route.ts
    │       ├── swap/
    │       │   ├── route.ts        # GET / POST
    │       │   └── [id]/
    │       │       └── route.ts    # PUT(同意/拒绝) / DELETE(取消)
    │       └── notify/
    │           └── route.ts        # POST (Webhook 推送)
    │
    ├── db/
    │   ├── schema.ts          # Drizzle 表定义 (唯一真相源)
    │   └── index.ts           # D1 数据库连接 helper
    │
    ├── lib/
    │   ├── auth.ts            # JWT 签发/验证/中间件
    │   ├── algorithm.ts       # 排班算法引擎
    │   ├── utils.ts           # cn() 等通用工具
    │   └── constants.ts       # 常量定义
    │
    ├── components/
    │   ├── ui/                # shadcn/ui 组件 (npx shadcn-ui add xxx)
    │   │   ├── button.tsx
    │   │   ├── card.tsx
    │   │   ├── input.tsx
    │   │   ├── dialog.tsx
    │   │   ├── table.tsx
    │   │   ├── select.tsx
    │   │   ├── checkbox.tsx
    │   │   ├── badge.tsx
    │   │   ├── toast.tsx
    │   │   └── ...
    │   ├── nav-bar.tsx        # 顶部导航
    │   ├── availability-grid.tsx  # 空闲状态填报网格
    │   ├── schedule-view.tsx  # 排班表展示 (表格 + 卡片两种模式)
    │   ├── stats-chart.tsx    # 统计图表
    │   └── swap-card.tsx      # 换班请求卡片
    │
    ├── hooks/
    │   ├── use-auth.ts        # 认证状态 hook
    │   └── use-api.ts         # API 请求 hook (封装 fetch + 错误处理)
    │
    └── middleware.ts          # Next.js 中间件 (JWT 校验 + 路由保护)
```

---

## 3. 数据库 Schema

### 3.1 Drizzle Schema 定义

以下是 `src/db/schema.ts` 的完整内容：

```typescript
import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// ========== 用户表 ==========
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role', { enum: ['super_admin', 'admin', 'member'] }).notNull().default('member'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 团队表 ==========
export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull().unique(), // 6位随机码
  createdBy: integer('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 团队成员表 ==========
export const teamMembers = sqliteTable('team_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  joinedAt: text('joined_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 排班模板表 ==========
// 模板定义了"一种排班方案"的时段结构
export const scheduleTemplates = sqliteTable('schedule_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),                    // 如 "日常值班"、"考试周"
  // daysConfig: JSON 字符串
  // 格式: [{"index":0,"label":"周一"},{"index":1,"label":"周二"},...]
  daysConfig: text('days_config').notNull(),
  // periodsConfig: JSON 字符串
  // 格式: [{"index":0,"label":"第一节大课","startTime":"08:00","endTime":"09:40"}, ...]
  periodsConfig: text('periods_config').notNull(),
  // constraints: JSON 字符串
  // 格式: {"maxPerDay":2,"maxPerWeek":10,"minRestHours":8,"excludePairs":[["用户A","用户B"]]}
  constraints: text('constraints').default('{}'),
  algorithm: text('algorithm', { enum: ['balanced', 'round_robin', 'preference', 'manual'] }).notNull().default('balanced'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 空闲状态表 ==========
// 每条记录 = 一个用户在某周某模板下某(天,时段)的偏好
export const availability = sqliteTable('availability', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: integer('template_id').notNull().references(() => scheduleTemplates.id, { onDelete: 'cascade' }),
  weekYear: text('week_year').notNull(),           // "2026-W19" 格式
  dayIndex: integer('day_index').notNull(),         // 0-based
  periodIndex: integer('period_index').notNull(),   // 0-based
  // preference: 1=不行, 2=勉强, 3=可以
  preference: integer('preference').notNull().default(3),
});
// 复合唯一约束: (userId, templateId, weekYear, dayIndex, periodIndex)

// ========== 排班结果表 ==========
export const schedules = sqliteTable('schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  templateId: integer('template_id').notNull().references(() => scheduleTemplates.id),
  weekYear: text('week_year').notNull(),            // "2026-W19"
  status: text('status', { enum: ['draft', 'published', 'confirmed'] }).notNull().default('draft'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  confirmedAt: text('confirmed_at'),
});

// ========== 排班槽位表 ==========
// 每条记录 = 某排班结果中某(天,时段)被安排的人
export const scheduleSlots = sqliteTable('schedule_slots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  scheduleId: integer('schedule_id').notNull().references(() => schedules.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id),  // null = 无人
  dayIndex: integer('day_index').notNull(),
  periodIndex: integer('period_index').notNull(),
});

// ========== 打卡记录表 ==========
export const checkins = sqliteTable('checkins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slotId: integer('slot_id').notNull().references(() => scheduleSlots.id),
  userId: integer('user_id').notNull().references(() => users.id),
  checkedAt: text('checked_at').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 值班次数统计表 ==========
// 物化视图，每次确认排班后更新
export const dutyStats = sqliteTable('duty_stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id),
  teamId: integer('team_id').notNull().references(() => teams.id),
  totalCount: integer('total_count').notNull().default(0),
  lastUpdated: text('last_updated').notNull().default(sql`CURRENT_TIMESTAMP`),
});

// ========== 换班申请表 ==========
export const swapRequests = sqliteTable('swap_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fromSlotId: integer('from_slot_id').notNull().references(() => scheduleSlots.id),
  requesterId: integer('requester_id').notNull().references(() => users.id),
  toSlotId: integer('to_slot_id').references(() => scheduleSlots.id),  // null = 找任何人
  accepterId: integer('accepter_id').references(() => users.id),
  status: text('status', { enum: ['pending', 'accepted', 'approved', 'rejected', 'cancelled'] }).notNull().default('pending'),
  reason: text('reason'),
  approvedBy: integer('approved_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  resolvedAt: text('resolved_at'),
});
```

### 3.2 关键索引

```sql
CREATE INDEX idx_availability_lookup ON availability(user_id, template_id, week_year);
CREATE INDEX idx_schedule_lookup ON schedules(template_id, week_year);
CREATE INDEX idx_slots_schedule ON schedule_slots(schedule_id);
CREATE INDEX idx_checkins_slot ON checkins(slot_id);
CREATE INDEX idx_duty_stats_user_team ON duty_stats(user_id, team_id);
CREATE INDEX idx_swap_status ON swap_requests(status);
CREATE UNIQUE INDEX idx_availability_unique ON availability(user_id, template_id, week_year, day_index, period_index);
```

---

## 4. API 接口规范

所有 API 返回 JSON，统一格式：

```typescript
// 成功
{ "ok": true, "data": ... }

// 失败
{ "ok": false, "error": "错误信息" }
```

### 4.1 认证 API

| 方法 | 路径 | 说明 | 请求体 | 权限 |
|------|------|------|--------|------|
| POST | `/api/auth/login` | 登录 | `{ username, password }` | 公开 |
| POST | `/api/auth/logout` | 登出 | — | 已登录 |
| GET | `/api/auth/me` | 获取当前用户信息 | — | 已登录 |

**登录流程**：
1. 校验 username + password (bcrypt compare)
2. 签发 JWT (有效期 7 天)，payload: `{ userId, role }`
3. 设置 `HttpOnly` Cookie: `token=<jwt>`
4. 返回用户信息

### 4.2 用户管理 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/users` | 列出团队成员 | admin |
| POST | `/api/users` | 创建用户 | admin |
| GET | `/api/users/[id]` | 查看用户详情 | admin 或自己 |
| PUT | `/api/users/[id]` | 修改用户信息 | admin 或自己 |
| DELETE | `/api/users/[id]` | 删除用户 | admin |

### 4.3 团队 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/teams` | 创建团队 | 已登录 |
| GET | `/api/teams/[id]` | 团队详情 | 团队成员 |
| POST | `/api/teams/[id]/invite` | 生成/刷新邀请码 | admin |
| POST | `/api/teams/[id]/members` | 通过邀请码加入 | 已登录 |
| DELETE | `/api/teams/[id]/members/[userId]` | 移除成员 | admin |

### 4.4 排班模板 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/templates` | 列出模板 | 团队成员 |
| POST | `/api/templates` | 创建模板 | admin |
| PUT | `/api/templates/[id]` | 修改模板 | admin |
| DELETE | `/api/templates/[id]` | 删除模板 | admin |

**创建模板请求体示例**：

```json
{
  "name": "日常值班",
  "teamId": 1,
  "daysConfig": [
    {"index": 0, "label": "周一"},
    {"index": 1, "label": "周二"},
    {"index": 2, "label": "周三"},
    {"index": 3, "label": "周四"},
    {"index": 4, "label": "周五"}
  ],
  "periodsConfig": [
    {"index": 0, "label": "第一节大课", "startTime": "08:00", "endTime": "09:40"},
    {"index": 1, "label": "第二节大课", "startTime": "10:00", "endTime": "11:40"},
    {"index": 2, "label": "中午", "startTime": "12:00", "endTime": "14:00"},
    {"index": 3, "label": "第三节大课", "startTime": "14:00", "endTime": "15:40"},
    {"index": 4, "label": "第四节大课", "startTime": "16:00", "endTime": "17:40"},
    {"index": 5, "label": "晚休息", "startTime": "17:40", "endTime": "19:00"},
    {"index": 6, "label": "晚自习", "startTime": "19:00", "endTime": "21:00"}
  ],
  "constraints": {
    "maxPerDay": 2,
    "maxPerWeek": 10
  },
  "algorithm": "balanced"
}
```

### 4.5 空闲状态 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/availability?templateId=X&weekYear=2026-W19` | 获取空闲状态 | 自己的 或 admin 查全部 |
| PUT | `/api/availability` | 批量更新空闲状态 | 成员自己 或 admin |

**批量更新请求体**：

```json
{
  "templateId": 1,
  "weekYear": "2026-W19",
  "slots": [
    {"dayIndex": 0, "periodIndex": 0, "preference": 3},
    {"dayIndex": 0, "periodIndex": 1, "preference": 2},
    {"dayIndex": 0, "periodIndex": 2, "preference": 1}
  ]
}
```

### 4.6 排班 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/schedule?templateId=X&weekYear=2026-W19` | 查看排班 | 团队成员 |
| POST | `/api/schedule` | 生成排班 | admin |
| PUT | `/api/schedule/confirm` | 确认排班 (计入次数) | admin |
| GET | `/api/schedule/export?format=csv&scheduleId=X` | 导出 | 团队成员 |

**生成排班请求体**：

```json
{
  "templateId": 1,
  "weekYear": "2026-W19"
}
```

### 4.7 打卡 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/checkin` | 打卡 | 被排班的成员 |
| GET | `/api/checkin?scheduleId=X` | 查看打卡状态 | 团队成员 |

### 4.8 换班 API

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/swap` | 发起换班 | 成员 |
| GET | `/api/swap?status=pending` | 查看换班请求 | 成员(自己的) / admin(全部) |
| PUT | `/api/swap/[id]` | 接受/拒绝/审批 | 对应角色 |
| DELETE | `/api/swap/[id]` | 取消 | 发起者 |

---

## 5. 排班算法

### 5.1 均匀分配算法 (balanced) — 默认

这是 V1 算法的增强版。

```
输入:
  - members[]: 成员列表
  - availability[member][day][period]: 偏好矩阵 (1/2/3)
  - dutyStats[member]: 历史累计值班次数
  - constraints: 约束规则

算法:
  1. 收集所有待分配槽位 (day, period)
  2. 对每个槽位，统计可用人数 (preference >= 2)
  3. 按可用人数升序排序（稀缺时段优先分配）
  4. 对排序后的槽位依次分配:
     a. 筛选可用成员 (preference >= 2，且未违反硬约束)
     b. 计算综合评分:
        score = dutyStats[m] + weekCount[m] - (preference[m] - 2) * weight
        其中 weight 是偏好权重因子 (默认 0.5)
     c. 选 score 最低的成员
     d. 如果有多人 score 相同，随机选择
     e. 更新 weekCount[chosen]++
  5. 返回排班结果

硬约束检查:
  - maxPerDay: 该成员当天已排班次数 < maxPerDay
  - maxPerWeek: 该成员本周已排班总数 < maxPerWeek
  - excludePairs: 检查互斥人员不在同一时段（多人排同一时段时）
```

### 5.2 轮转制 (round_robin)

```
1. 按历史次数升序排列成员列表
2. 维护轮转指针 pointer = 0
3. 按(天, 时段)顺序遍历所有槽位:
   a. 从 pointer 开始，找下一个对该槽位有空闲的成员
   b. 分配该成员
   c. pointer = (pointer + 1) % memberCount
```

### 5.3 偏好优先 (preference)

```
与 balanced 相同，但 weight 设为 2.0，大幅提高偏好的影响力。
即更倾向于把"preference=3(很想值)"的人安排上，而非平均。
```

### 5.4 手动模式 (manual)

不运行算法，管理员在 UI 上拖拽指定每个槽位的人选。

---

## 6. 认证实现

### 6.1 JWT 方案

```typescript
// src/lib/auth.ts

import { SignJWT, jwtVerify } from 'jose';

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'default-secret-change-me');
const ALG = 'HS256';

export async function signToken(payload: { userId: number; role: string }) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: ALG })
    .setExpirationTime('7d')
    .setIssuedAt()
    .sign(SECRET);
}

export async function verifyToken(token: string) {
  const { payload } = await jwtVerify(token, SECRET);
  return payload as { userId: number; role: string };
}
```

### 6.2 中间件

```typescript
// src/middleware.ts

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from './lib/auth';

const PUBLIC_PATHS = ['/login', '/api/auth/login', '/_next', '/favicon.ico'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 公开路径放行
  if (PUBLIC_PATHS.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = request.cookies.get('token')?.value;
  if (!token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  try {
    const payload = await verifyToken(token);
    // 把用户信息传给后续处理
    const headers = new Headers(request.headers);
    headers.set('x-user-id', String(payload.userId));
    headers.set('x-user-role', payload.role);
    return NextResponse.next({ headers });
  } catch {
    return NextResponse.redirect(new URL('/login', request.url));
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

---

## 7. 页面设计要点

### 7.1 登录页 (`/login`)

- 居中卡片式布局
- 用户名 + 密码输入
- "通过邀请码加入团队" 入口
- 移动端: 全屏，大输入框，大按钮

### 7.2 成员仪表盘 (`/dashboard`)

- **顶栏**: Logo + 团队名 + 用户头像下拉菜单
- **主区域分为 3 个 Card**:
  1. **本周排班表**: 表格视图 (桌面) / 卡片列表视图 (手机)
  2. **我的空闲填报**: 交互式网格，三色按钮 (绿/黄/红 = 可以/勉强/不行)
  3. **值班统计**: 柱状图显示所有成员累计次数
- **底部**: 快捷操作 (换班申请、打卡)

### 7.3 管理员面板 (`/admin`)

- **操作区 (顶部)**:
  - 选择模板 + 选择周数
  - 按钮组: 生成排班 | 确认排班 | 导出
- **排班预览**: 可编辑表格，支持拖拽调整
- **成员管理**: 表格 + 添加/删除按钮
- **模板管理**: 表单 (自定义天数、时段、约束)

### 7.4 移动端适配策略

- **断点**: `sm: 640px`, `md: 768px`, `lg: 1024px`
- **排班表**: 桌面=表格，移动=按天展开的卡片列表
- **空闲填报**: 桌面=全网格，移动=左右滑动的日期 Tab + 纵向时段列表
- **导航**: 桌面=顶部导航栏，移动=底部 Tab 栏

---

## 8. Cloudflare 配置

### 8.1 wrangler.toml

```toml
name = "schedule-pro"
compatibility_date = "2024-09-23"
compatibility_flags = ["nodejs_compat"]
pages_build_output_dir = ".vercel/output/static"

[[d1_databases]]
binding = "DB"
database_name = "schedule-pro-db"
database_id = "<创建后填入>"
```

### 8.2 D1 数据库操作

```bash
# 创建数据库
npx wrangler d1 create schedule-pro-db

# 应用迁移
npx wrangler d1 execute schedule-pro-db --local --file=drizzle/0000_initial.sql

# 远程执行
npx wrangler d1 execute schedule-pro-db --remote --file=drizzle/0000_initial.sql
```

### 8.3 本地开发

```bash
# 方法1: 使用 wrangler pages dev (推荐)
npx @cloudflare/next-on-pages
npx wrangler pages dev .vercel/output/static --d1 DB=schedule-pro-db

# 方法2: 普通 next dev + 本地 SQLite 模拟 D1
# 需要条件编译切换数据库连接方式
```

### 8.4 获取 D1 实例

```typescript
// src/db/index.ts

import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export function getDb(env: { DB: D1Database }) {
  return drizzle(env.DB, { schema });
}

// 在 API Route 中使用:
// Next.js on Cloudflare Pages 通过 getRequestContext() 获取 env
import { getRequestContext } from '@cloudflare/next-on-pages';

export const runtime = 'edge';

export async function GET() {
  const { env } = getRequestContext();
  const db = getDb(env);
  const users = await db.select().from(schema.users);
  return Response.json({ ok: true, data: users });
}
```

---

## 9. 部署流程

### 9.1 首次部署

```bash
# 1. 安装依赖
npm install

# 2. 登录 Cloudflare
npx wrangler login

# 3. 创建 D1 数据库
npx wrangler d1 create schedule-pro-db
# 把返回的 database_id 填入 wrangler.toml

# 4. 生成迁移
npx drizzle-kit generate

# 5. 执行迁移 (远程)
npx wrangler d1 execute schedule-pro-db --remote --file=drizzle/0000_initial.sql

# 6. 构建
npx @cloudflare/next-on-pages

# 7. 部署
npx wrangler pages deploy .vercel/output/static --project-name schedule-pro

# 8. 设置环境变量
npx wrangler pages secret put JWT_SECRET --project-name schedule-pro
```

### 9.2 后续更新

```bash
git add -A && git commit -m "update"
npx @cloudflare/next-on-pages
npx wrangler pages deploy .vercel/output/static --project-name schedule-pro
```

### 9.3 CI/CD (可选)

连接 GitHub 仓库到 Cloudflare Pages，每次 push 自动构建部署。

Build command: `npx @cloudflare/next-on-pages`
Build output directory: `.vercel/output/static`

---

## 10. 初始化数据

首次部署后，需要创建管理员账号。通过 D1 控制台直接执行：

```sql
-- 创建管理员 (密码需要先用 bcryptjs 生成 hash)
INSERT INTO users (username, password_hash, display_name, role)
VALUES ('admin', '$2a$10$xxxx...', '管理员', 'super_admin');

-- 创建默认团队
INSERT INTO teams (name, invite_code, created_by)
VALUES ('我的团队', 'ABC123', 1);

-- 把管理员加入团队
INSERT INTO team_members (team_id, user_id, role)
VALUES (1, 1, 'admin');
```

或者实现一个 `/api/setup` 一次性初始化接口（检测数据库为空时自动创建）。

---

## 11. 开发顺序建议

按以下顺序实现，每步完成后可验证：

```
Step 1: 项目骨架
  创建 Next.js 项目 + TailwindCSS + shadcn/ui 初始化
  验证: npm run dev 能看到首页

Step 2: 数据库
  编写 schema.ts + 生成迁移 + 本地 D1 创建表
  验证: wrangler d1 execute --local 成功

Step 3: 认证
  实现 login API + JWT + middleware
  验证: POST /api/auth/login 返回 token，带 Cookie 访问 /api/auth/me 返回用户

Step 4: 登录页 UI
  实现 /login 页面
  验证: 浏览器登录成功跳转 /dashboard

Step 5: 用户管理 API + UI
  实现 CRUD API + /admin/users 页面
  验证: 管理员可增删改成员

Step 6: 排班模板 API + UI
  实现模板 CRUD + /admin/templates 页面
  验证: 管理员可创建自定义模板

Step 7: 空闲填报 API + UI
  实现 availability API + /dashboard 中的填报网格
  验证: 成员可填报并保存空闲状态

Step 8: 排班算法 + API + UI
  实现 algorithm.ts + /api/schedule + /admin/schedule
  验证: 生成排班 → 预览 → 确认 → 次数累加

Step 9: 打卡 + 统计
  实现 checkin API + stats 图表
  验证: 成员打卡，数据看板展示正确

Step 10: 换班
  实现 swap API + UI
  验证: 完整换班流程

Step 11: 部署
  Cloudflare Pages 部署 + D1 迁移
  验证: 公网可访问

Step 12: PWA + 通知 (可选)
  manifest.json + service worker + Webhook 集成
```

---

## 12. 关键依赖清单

```json
{
  "dependencies": {
    "next": "^14.2.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "drizzle-orm": "^0.33.0",
    "jose": "^5.6.0",
    "bcryptjs": "^2.4.3",
    "clsx": "^2.1.0",
    "tailwind-merge": "^2.3.0",
    "lucide-react": "^0.400.0",
    "recharts": "^2.12.0",
    "@radix-ui/react-slot": "^1.0.0",
    "class-variance-authority": "^0.7.0"
  },
  "devDependencies": {
    "@cloudflare/next-on-pages": "^1.12.0",
    "@cloudflare/workers-types": "^4.20240614.0",
    "wrangler": "^3.60.0",
    "drizzle-kit": "^0.24.0",
    "typescript": "^5.5.0",
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.0",
    "autoprefixer": "^10.4.0",
    "@types/bcryptjs": "^2.4.0",
    "@types/node": "^20.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "eslint": "^8.0.0",
    "eslint-config-next": "^14.2.0"
  }
}
```

---

## 13. 环境变量

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `JWT_SECRET` | JWT 签名密钥 (至少 32 字符) | `my-super-secret-key-change-me-in-production` |
| `DB` | D1 数据库绑定 (wrangler 自动注入) | — |

本地开发在 `.dev.vars` 文件中设置：

```
JWT_SECRET=local-dev-secret-32chars-minimum!!
```

---

## 14. 从 V1 迁移

如果要把现有 PHP 版的数据迁移到新系统：

```
1. 读取 schedule_data.json
2. 对每个用户:
   - 创建 users 记录 (password 需要 bcrypt 重新哈希)
   - 创建 team_members 记录
3. 创建默认排班模板 (5天×7时段)
4. 迁移 totalCounts → duty_stats
5. 迁移 weeklySchedules → schedules + schedule_slots
6. 迁移 checkins
```

可写一个一次性迁移脚本 `scripts/migrate-v1.ts`。

---

*文档版本: v1.0*
*最后更新: 2026-05-06*

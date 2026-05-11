import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role', { enum: ['super_admin', 'admin', 'member'] }).notNull().default('member'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex('idx_users_username').on(table.username),
])

export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull(),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex('idx_teams_invite_code').on(table.inviteCode),
])

export const teamMembers = sqliteTable('team_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  joinedAt: text('joined_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex('idx_team_members_unique').on(table.teamId, table.userId),
  index('idx_team_members_team').on(table.teamId),
  index('idx_team_members_user').on(table.userId),
])

export const scheduleTemplates = sqliteTable('schedule_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  daysConfig: text('days_config').notNull(),
  periodsConfig: text('periods_config').notNull(),
  constraints: text('constraints').notNull().default('{}'),
  algorithm: text('algorithm', { enum: ['balanced', 'round_robin', 'preference', 'manual'] }).notNull().default('balanced'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index('idx_schedule_templates_team').on(table.teamId),
])

export const availability = sqliteTable('availability', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: integer('template_id').notNull().references(() => scheduleTemplates.id, { onDelete: 'cascade' }),
  weekYear: text('week_year').notNull(),
  dayIndex: integer('day_index').notNull(),
  periodIndex: integer('period_index').notNull(),
  preference: integer('preference').notNull().default(3),
}, (table) => [
  index('idx_availability_lookup').on(table.userId, table.templateId, table.weekYear),
  uniqueIndex('idx_availability_unique').on(table.userId, table.templateId, table.weekYear, table.dayIndex, table.periodIndex),
])

export const schedules = sqliteTable('schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  templateId: integer('template_id').notNull().references(() => scheduleTemplates.id, { onDelete: 'cascade' }),
  weekYear: text('week_year').notNull(),
  status: text('status', { enum: ['draft', 'published', 'confirmed'] }).notNull().default('draft'),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  confirmedAt: text('confirmed_at'),
}, (table) => [
  index('idx_schedule_lookup').on(table.templateId, table.weekYear),
])

export const scheduleSlots = sqliteTable('schedule_slots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  scheduleId: integer('schedule_id').notNull().references(() => schedules.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  dayIndex: integer('day_index').notNull(),
  periodIndex: integer('period_index').notNull(),
}, (table) => [
  index('idx_slots_schedule').on(table.scheduleId),
  index('idx_slots_user').on(table.userId),
])

export const checkins = sqliteTable('checkins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slotId: integer('slot_id').notNull().references(() => scheduleSlots.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  checkedAt: text('checked_at').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index('idx_checkins_slot').on(table.slotId),
  index('idx_checkins_user').on(table.userId),
])

export const dutyStats = sqliteTable('duty_stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  totalCount: integer('total_count').notNull().default(0),
  lastUpdated: text('last_updated').notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex('idx_duty_stats_user_team').on(table.userId, table.teamId),
  index('idx_duty_stats_team').on(table.teamId),
])

export const swapRequests = sqliteTable('swap_requests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fromSlotId: integer('from_slot_id').notNull().references(() => scheduleSlots.id, { onDelete: 'cascade' }),
  requesterId: integer('requester_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  toSlotId: integer('to_slot_id').references(() => scheduleSlots.id, { onDelete: 'set null' }),
  accepterId: integer('accepter_id').references(() => users.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['pending', 'accepted', 'approved', 'rejected', 'cancelled'] }).notNull().default('pending'),
  reason: text('reason'),
  approvedBy: integer('approved_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
  resolvedAt: text('resolved_at'),
}, (table) => [
  index('idx_swap_status').on(table.status),
  index('idx_swap_requester').on(table.requesterId),
  index('idx_swap_accepter').on(table.accepterId),
])

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Team = typeof teams.$inferSelect
export type NewTeam = typeof teams.$inferInsert

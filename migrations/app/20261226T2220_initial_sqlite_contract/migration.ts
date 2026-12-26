#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6ad1a91cc75eb98c2ef60f944e243b81062145bae6d2ee736afe48becdf85177/contract';
import endContract from '../../snapshots/6ad1a91cc75eb98c2ef60f944e243b81062145bae6d2ee736afe48becdf85177/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  lit,
  primaryKey,
  sql,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'attendances',
        columns: [
          col('comment', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('event_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('is_late', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('status', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updated_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('user_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['event_id', 'user_id']),
          foreignKey(['event_id'], 'events', ['id'], { onDelete: 'cascade' }),
          foreignKey(['user_id'], 'users', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'event_series',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('created_by', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('end_time', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('location', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('min_participants', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('response_deadline_hours', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('start_time', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('team_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('timezone', 'TEXT', {
            notNull: true,
            default: lit('Europe/Berlin'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('title', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('type', 'TEXT', {
            notNull: true,
            default: lit('TRAINING'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('valid_from', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('valid_until', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('weekday', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['created_by'], 'users', ['id']),
          foreignKey(['team_id'], 'teams', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'events',
        columns: [
          col('cancelled', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('cancelled_by_series_end', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('ends_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('location', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('min_participants', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('occurrence_week', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('response_deadline', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('response_deadline_hours', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('schedule_override', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('series_id', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('starts_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('team_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('title', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['series_id', 'occurrence_week']),
          foreignKey(['series_id'], 'event_series', ['id'], { onDelete: 'setNull' }),
          foreignKey(['team_id'], 'teams', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'guest_players',
        columns: [
          col('added_by', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('event_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('note', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['added_by'], 'users', ['id']),
          foreignKey(['event_id'], 'events', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'invite_links',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('created_by', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('expires_at', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('max_uses', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('revoked_at', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('team_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('token', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('uses_count', 'INTEGER', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['token']),
          foreignKey(['created_by'], 'users', ['id']),
          foreignKey(['team_id'], 'teams', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'memberships',
        columns: [
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('is_trainer', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('joined_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('role', 'TEXT', {
            notNull: true,
            default: lit('MEMBER'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('team_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('user_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['user_id', 'team_id']),
          foreignKey(['team_id'], 'teams', ['id'], { onDelete: 'cascade' }),
          foreignKey(['user_id'], 'users', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'refresh_tokens',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('expires_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('revoked_at', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('token_hash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('user_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['token_hash']),
          foreignKey(['user_id'], 'users', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'team_logos',
        columns: [
          col('content_type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('image', 'BLOB', { notNull: true, codecRef: { codecId: 'sqlite/blob@1' } }),
          col('team_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['team_id']),
          foreignKey(['team_id'], 'teams', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'teams',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('created_by', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sport', 'TEXT', {
            notNull: true,
            default: lit('volleyball'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
        ],
        constraints: [primaryKey(['id']), foreignKey(['created_by'], 'users', ['id'])],
      }),
      this.createTable({
        table: 'users',
        columns: [
          col('created_at', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime@1' },
          }),
          col('display_name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('email', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('password_hash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('player_position', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['email'])],
      }),
      this.createIndex({
        table: 'attendances',
        index: 'attendances_event_id_idx_a0568112',
        columns: ['event_id'],
      }),
      this.createIndex({
        table: 'attendances',
        index: 'attendances_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        table: 'event_series',
        index: 'event_series_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
      this.createIndex({
        table: 'event_series',
        index: 'event_series_team_id_idx_d177da93',
        columns: ['team_id'],
      }),
      this.createIndex({
        table: 'events',
        index: 'events_series_id_idx_57e32972',
        columns: ['series_id'],
      }),
      this.createIndex({
        table: 'events',
        index: 'events_team_id_idx_d177da93',
        columns: ['team_id'],
      }),
      this.createIndex({
        table: 'events',
        index: 'events_team_id_starts_at_idx_dab0137a',
        columns: ['team_id', 'starts_at'],
      }),
      this.createIndex({
        table: 'guest_players',
        index: 'guest_players_added_by_idx_fb1e0541',
        columns: ['added_by'],
      }),
      this.createIndex({
        table: 'guest_players',
        index: 'guest_players_event_id_idx_a0568112',
        columns: ['event_id'],
      }),
      this.createIndex({
        table: 'invite_links',
        index: 'invite_links_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
      this.createIndex({
        table: 'invite_links',
        index: 'invite_links_team_id_idx_d177da93',
        columns: ['team_id'],
      }),
      this.createIndex({
        table: 'memberships',
        index: 'memberships_team_id_idx_d177da93',
        columns: ['team_id'],
      }),
      this.createIndex({
        table: 'memberships',
        index: 'memberships_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        table: 'refresh_tokens',
        index: 'refresh_tokens_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        table: 'teams',
        index: 'teams_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);

import type { Breakdown, Source } from '@thumbsy/contract';
import { sql } from 'drizzle-orm';
import {
  customType,
  bigint,
  char,
  datetime,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

/**
 * A value stored as JSON text. MariaDB's JSON type is plain LONGTEXT, which
 * the driver hands back unparsed, so the conversion happens here.
 */
function jsonText<T>(name: string) {
  return customType<{ data: T; driverData: string }>({
    dataType: () => 'longtext',
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (value) => JSON.parse(value) as T,
  })(name);
}

export const questions = mysqlTable('questions', {
  id: varchar('id', { length: 100 }).primaryKey(),
  wording: text('wording').notNull(),
  unit: varchar('unit', { length: 100 }).notNull(),
  trueAnswer: bigint('true_answer', {
    mode: 'number',
    unsigned: true,
  }).notNull(),
  sources: jsonText<Source[]>('sources').notNull(),
  breakdown: jsonText<Breakdown>('breakdown').notNull(),
});

export const estimates = mysqlTable(
  'estimates',
  {
    id: bigint('id', { mode: 'number', unsigned: true })
      .autoincrement()
      .primaryKey(),
    /** Anonymous identifier generated on the Player's device. */
    playerId: char('player_id', { length: 36 }).notNull(),
    questionId: varchar('question_id', { length: 100 })
      .notNull()
      .references(() => questions.id),
    value: bigint('value', { mode: 'number', unsigned: true }).notNull(),
    sentAt: datetime('sent_at', { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    // One Estimate per Player and question. Ticket 04 adds the Daily Set date.
    uniqueIndex('estimates_player_question').on(
      table.playerId,
      table.questionId,
    ),
  ],
);

CREATE TABLE `daily_sets` (
	`date` date NOT NULL,
	`first_question_id` varchar(100) NOT NULL,
	`second_question_id` varchar(100) NOT NULL,
	`third_question_id` varchar(100) NOT NULL,
	`from_archive` boolean NOT NULL DEFAULT false,
	CONSTRAINT `daily_sets_date` PRIMARY KEY(`date`)
);
--> statement-breakpoint
-- Estimates sent before Daily Sets existed belong to no date. Only local development data exists at this point.
DELETE FROM `estimates`;--> statement-breakpoint
ALTER TABLE `estimates` DROP INDEX `estimates_player_question`;--> statement-breakpoint
ALTER TABLE `estimates` ADD `daily_set_date` date NOT NULL;--> statement-breakpoint
ALTER TABLE `estimates` ADD CONSTRAINT `estimates_player_question_date` UNIQUE(`player_id`,`question_id`,`daily_set_date`);--> statement-breakpoint
ALTER TABLE `daily_sets` ADD CONSTRAINT `daily_sets_first_question_id_questions_id_fk` FOREIGN KEY (`first_question_id`) REFERENCES `questions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `daily_sets` ADD CONSTRAINT `daily_sets_second_question_id_questions_id_fk` FOREIGN KEY (`second_question_id`) REFERENCES `questions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `daily_sets` ADD CONSTRAINT `daily_sets_third_question_id_questions_id_fk` FOREIGN KEY (`third_question_id`) REFERENCES `questions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `estimates` ADD CONSTRAINT `estimates_daily_set_date_daily_sets_date_fk` FOREIGN KEY (`daily_set_date`) REFERENCES `daily_sets`(`date`) ON DELETE no action ON UPDATE no action;
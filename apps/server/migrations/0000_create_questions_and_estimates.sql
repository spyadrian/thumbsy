CREATE TABLE `estimates` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`player_id` char(36) NOT NULL,
	`question_id` varchar(100) NOT NULL,
	`value` bigint unsigned NOT NULL,
	`sent_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `estimates_id` PRIMARY KEY(`id`),
	CONSTRAINT `estimates_player_question` UNIQUE(`player_id`,`question_id`)
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` varchar(100) NOT NULL,
	`wording` text NOT NULL,
	`unit` varchar(100) NOT NULL,
	`true_answer` bigint unsigned NOT NULL,
	CONSTRAINT `questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `estimates` ADD CONSTRAINT `estimates_question_id_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE no action ON UPDATE no action;
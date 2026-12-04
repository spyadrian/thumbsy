ALTER TABLE `questions` ADD `frame` longtext NOT NULL;--> statement-breakpoint
UPDATE `questions` SET `frame` = '{"place":"","period":""}' WHERE `frame` = '';

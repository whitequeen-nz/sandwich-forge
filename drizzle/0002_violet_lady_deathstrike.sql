CREATE TABLE `user_recipes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(128) NOT NULL,
	`emoji` varchar(8) DEFAULT '🥪',
	`tagline` text,
	`tags` json,
	`difficulty` enum('starter','mid','advanced') NOT NULL DEFAULT 'mid',
	`config` json NOT NULL,
	`estimatedCostCents` int DEFAULT 0,
	`sourceBuildId` int,
	`useCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_recipes_id` PRIMARY KEY(`id`)
);

CREATE TABLE `llm_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`providerKey` varchar(64) NOT NULL,
	`apiKey` text,
	`baseUrl` text,
	`model` varchar(128),
	`customName` varchar(128),
	`isActive` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `llm_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `build_logs` MODIFY COLUMN `agent` enum('architect','security','backend','frontend','qa','devops','orchestrator','system') NOT NULL;--> statement-breakpoint
ALTER TABLE `build_logs` MODIFY COLUMN `stage` enum('planning','scaffolding','securing','backend','frontend','devops','verifying','human-gate','finalizing','done','failed') NOT NULL;
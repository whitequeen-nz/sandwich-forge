CREATE TABLE `build_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`buildId` int NOT NULL,
	`agent` enum('architect','security','backend','frontend','qa','orchestrator','system') NOT NULL,
	`stage` enum('planning','scaffolding','securing','backend','frontend','verifying','human-gate','finalizing','done','failed') NOT NULL,
	`level` enum('info','warn','error','success','hitl') NOT NULL DEFAULT 'info',
	`messageHuman` text NOT NULL,
	`messageAI` text,
	`metadata` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `build_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `builds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectName` varchar(128) NOT NULL,
	`mode` enum('fresh','frame','existing') NOT NULL,
	`status` enum('queued','planning','scaffolding','securing','backend','frontend','verifying','human-gate','finalizing','done','failed') NOT NULL DEFAULT 'queued',
	`config` json NOT NULL,
	`stackSummary` json,
	`featuresSummary` json,
	`crewSummary` json,
	`estimatedCostCents` int DEFAULT 0,
	`outputRepoUrl` text,
	`outputFileTree` json,
	`outputGeneratedFiles` json,
	`securityReport` json,
	`hitlApproved` boolean DEFAULT false,
	`hitlApprovedAt` timestamp,
	`hitlApprovedBy` int,
	`errorMessage` text,
	`startedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `builds_id` PRIMARY KEY(`id`)
);

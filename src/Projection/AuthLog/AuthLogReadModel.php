<?php

declare(strict_types=1);

namespace App\Projection\AuthLog;

use App\Projection\Table;
use Doctrine\DBAL\Types\Types;
use Xm\SymfonyBundle\EventStore\Projection\AbstractReadModel;

final class AuthLogReadModel extends AbstractReadModel
{
    protected const string TABLE = Table::AUTH_LOG;
    public const int EMAIL_MAX_LENGTH = 254;
    /** The columns with values sent by the browser, which can be any length. */
    private const array MAX_LENGTHS = [
        'email'      => self::EMAIL_MAX_LENGTH,
        'user_agent' => 500,
    ];
    private const array TYPES = ['occurred_at' => Types::DATETIME_IMMUTABLE];

    #[\Override]
    public function init(): void
    {
        $tableName = self::TABLE;

        $sql = <<<EOT
CREATE TABLE `{$tableName}` (
  `auth_log_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
  `event_type` varchar(50) COLLATE utf8mb4_0900_bin NOT NULL,
  `user_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DEFAULT NULL,
  `impersonated_user_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin DEFAULT NULL,
  `email` varchar(254) COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_0900_bin NOT NULL,
  `user_agent` varchar(500) COLLATE utf8mb4_0900_bin DEFAULT NULL,
  `route` varchar(255) COLLATE utf8mb4_0900_bin DEFAULT NULL,
  `error_message` varchar(500) COLLATE utf8mb4_0900_bin DEFAULT NULL,
  `occurred_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
EOT;

        $this->connection->executeQuery($sql);

        $sql = <<<EOT
ALTER TABLE `{$tableName}`
  ADD PRIMARY KEY (`auth_log_id`),
  ADD INDEX `user_id` (`user_id`),
  ADD INDEX `impersonated_user_id` (`impersonated_user_id`),
  ADD INDEX `occurred_at` (`occurred_at`);
EOT;

        $this->connection->executeQuery($sql);
    }

    /**
     * Cuts the values that are too long for their column: a failed insert would stop the projection at that event, &
     * it's run on every sign-in, so no one could sign in.
     *
     * @param array<string, mixed> $data
     */
    protected function insert(array $data): void
    {
        foreach (self::MAX_LENGTHS as $column => $maxLength) {
            if (isset($data[$column])) {
                $data[$column] = mb_substr($data[$column], 0, $maxLength);
            }
        }

        $this->connection->insert(self::TABLE, $data, self::TYPES);
    }
}

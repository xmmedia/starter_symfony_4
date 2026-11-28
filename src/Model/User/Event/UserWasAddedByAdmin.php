<?php

declare(strict_types=1);

namespace App\Model\User\Event;

use App\Model\User\Name;
use App\Model\User\Role;
use App\Model\User\UserData;
use App\Model\User\UserId;
use Xm\SymfonyBundle\EventSourcing\AggregateChanged;
use Xm\SymfonyBundle\Model\Email;

final class UserWasAddedByAdmin extends AggregateChanged
{
    private Email $email;
    private Role $role;
    private bool $active;
    private Name $firstName;
    private Name $lastName;
    private bool $sendInvite;
    private UserData $userData;

    public static function now(
        UserId $userId,
        Email $email,
        Role $role,
        bool $active,
        Name $firstName,
        Name $lastName,
        bool $sendInvite,
        UserData $userData,
    ): self {
        $event = self::occur($userId->toString(), [
            'email'      => $email->toString(),
            'role'       => $role->value,
            'active'     => $active,
            'firstName'  => $firstName->toString(),
            'lastName'   => $lastName->toString(),
            'sendInvite' => $sendInvite,
            'userData'   => $userData->toArray(),
        ]);

        $event->email = $email;
        $event->role = $role;
        $event->active = $active;
        $event->firstName = $firstName;
        $event->lastName = $lastName;
        $event->sendInvite = $sendInvite;
        $event->userData = $userData;

        return $event;
    }

    public function userId(): UserId
    {
        return UserId::fromString($this->aggregateId());
    }

    public function email(): Email
    {
        $this->email ??= Email::fromString($this->payload['email']);

        return $this->email;
    }

    public function role(): Role
    {
        $this->role ??= Role::from($this->payload['role']);

        return $this->role;
    }

    public function active(): bool
    {
        $this->active ??= $this->payload['active'];

        return $this->active;
    }

    public function firstName(): Name
    {
        $this->firstName ??= Name::fromString($this->payload['firstName']);

        return $this->firstName;
    }

    public function lastName(): Name
    {
        $this->lastName ??= Name::fromString($this->payload['lastName']);

        return $this->lastName;
    }

    public function sendInvite(): bool
    {
        $this->sendInvite ??= $this->payload['sendInvite'];

        return $this->sendInvite;
    }

    public function userData(): UserData
    {
        $this->userData ??= UserData::fromArray($this->payload['userData']);

        return $this->userData;
    }
}

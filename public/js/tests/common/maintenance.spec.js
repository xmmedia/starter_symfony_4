import { afterEach, describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import {
    endMaintenance,
    isMaintenanceError,
    maintenance,
    maintenanceDetails,
    maintenanceLink,
    maintenanceModalOpen,
    startMaintenance,
} from '@/common/maintenance';
import { GraphQlErrorCodes } from '@/common/lib';
import { flush, run } from '@tests/helpers/apollo_link';

const maintenanceBody = (message, until = null) => ({
    errors: [ { message, extensions: { code: GraphQlErrorCodes.MAINTENANCE, until } } ],
});

describe('maintenance', () => {
    afterEach(() => {
        endMaintenance();
    });

    describe('maintenanceDetails', () => {
        it('returns the message & until', () => {
            const message = faker.lorem.sentence();
            const until = faker.date.soon().toISOString();

            expect(maintenanceDetails(503, maintenanceBody(message, until))).toEqual({ message, until });
        });

        it('defaults until to null', () => {
            const body = maintenanceBody(faker.lorem.sentence());
            delete body.errors[0].extensions.until;

            expect(maintenanceDetails(503, body).until).toBeNull();
        });

        it.each([
            [ 'another status', 500, maintenanceBody('Down') ],
            [ 'another code', 503, { errors: [ { extensions: { code: GraphQlErrorCodes.FORBIDDEN } } ] } ],
            [ 'no body', 503, undefined ],
        ])('returns null for %s', (label, status, body) => {
            expect(maintenanceDetails(status, body)).toBeNull();
        });
    });

    it('recognises a maintenance network error', () => {
        expect(isMaintenanceError({ statusCode: 503, result: maintenanceBody('Down') })).toBe(true);
        expect(isMaintenanceError({ statusCode: 500, result: {} })).toBe(false);
        expect(isMaintenanceError(undefined)).toBe(false);
    });

    it('opens the modal only when it starts', () => {
        startMaintenance({ message: faker.lorem.sentence(), until: null });

        expect(maintenanceModalOpen.value).toBe(true);

        maintenanceModalOpen.value = false;
        const details = { message: faker.lorem.sentence(), until: null };
        startMaintenance(details);

        expect(maintenanceModalOpen.value).toBe(false);
        expect(maintenance.value).toEqual(details);
    });

    describe('maintenanceLink', () => {
        it('passes results through', async () => {
            const result = { data: { Me: null } };
            const request = run(maintenanceLink, [ { result } ]);
            await flush();

            expect(request.next).toHaveBeenCalledWith(result);
            expect(request.complete).toHaveBeenCalled();
        });

        it('passes other errors through', async () => {
            const error = new Error(faker.lorem.sentence());
            const request = run(maintenanceLink, [ { error } ]);
            await flush();

            expect(request.error).toHaveBeenCalledWith(error);
        });

        it('holds a request until maintenance ends, then re-sends it', async () => {
            const message = faker.lorem.sentence();
            const result = { data: { Me: null } };
            const request = run(maintenanceLink, [
                { error: { statusCode: 503, result: maintenanceBody(message) } },
                { result },
            ]);
            await flush();

            expect(request.error).not.toHaveBeenCalled();
            expect(request.next).not.toHaveBeenCalled();
            expect(maintenance.value.message).toBe(message);
            expect(maintenanceModalOpen.value).toBe(true);

            endMaintenance();
            await flush();

            expect(request.attempts()).toBe(2);
            expect(request.next).toHaveBeenCalledWith(result);
            expect(maintenance.value).toBeNull();
            expect(maintenanceModalOpen.value).toBe(false);
        });

        it('doesn\'t re-send an unsubscribed request', async () => {
            const request = run(maintenanceLink, [
                { error: { statusCode: 503, result: maintenanceBody('Down') } },
                { result: { data: {} } },
            ]);
            await flush();

            request.unsubscribe();
            endMaintenance();
            await flush();

            expect(request.attempts()).toBe(1);
        });
    });
});

import { describe, expect, it } from 'vitest';
import { createActor, createMachine } from 'xstate';
import { add, edit, list, viewWithDelete } from '@/common/state_machines';

const start = (config) => createActor(createMachine(config)).start();

describe('state machines', () => {
    it('reloads a list', () => {
        const actor = start(list);

        actor.send({ type: 'LOADED' });
        actor.send({ type: 'UPDATE' });

        expect(actor.getSnapshot().value).toBe('loading');
    });

    it('goes back to ready when adding fails', () => {
        const actor = start(add);

        actor.send({ type: 'SUBMIT' });
        actor.send({ type: 'ERROR' });

        expect(actor.getSnapshot().value).toBe('ready');
    });

    it('goes back to loaded when deleting fails', () => {
        const actor = start(viewWithDelete);

        actor.send({ type: 'LOADED' });
        actor.send({ type: 'DELETE' });
        actor.send({ type: 'ERROR' });

        expect(actor.getSnapshot().value).toBe('loaded');
    });

    it('saves an edit', () => {
        const actor = start(edit);

        actor.send({ type: 'LOADED' });
        expect(actor.getSnapshot().matches('ready')).toBe(true);

        actor.send({ type: 'SAVE' });
        expect(actor.getSnapshot().matches({ ready: 'saving' })).toBe(true);

        actor.send({ type: 'SAVED' });
        expect(actor.getSnapshot().matches({ ready: 'saved' })).toBe(true);
    });

    it('ignores saving an edit before it\'s loaded', () => {
        const actor = start(edit);

        actor.send({ type: 'SAVE' });

        expect(actor.getSnapshot().value).toBe('loading');
    });
});

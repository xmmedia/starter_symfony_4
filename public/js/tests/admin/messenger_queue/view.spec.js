import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import MessengerQueueView from '@/admin/messenger_queue/view.vue';
import LocalTime from '@/common/local_time.vue';
import { GetMessengerQueueMessageQuery } from '@/admin/queries/messenger_queue_message.query.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { rejectQuery, resetApollo, resolveQuery, variablesOf } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const id = faker.number.int({ min: 1, max: 10000 });
const queueMessage = (overrides = {}) => ({
    id,
    queueName: 'default',
    messageClass: 'App\\Message\\' + faker.word.noun(),
    createdAt: faker.date.past().toISOString(),
    availableAt: faker.date.past().toISOString(),
    deliveredAt: null,
    ...overrides,
});

describe('the messenger queue view', () => {
    const mountView = async (message) => {
        const wrapper = mount(MessengerQueueView, {
            props: { id: String(id) },
            global: {
                plugins: [ await createTestRouter([ 'admin-messenger-queue' ]) ],
                components: { ...adminGlobals.components, LocalTime },
                stubs: { teleport: true },
            },
        });
        if (undefined !== message) {
            resolveQuery(GetMessengerQueueMessageQuery, { MessengerQueueMessage: message });
            await flushPromises();
        }

        return wrapper;
    };
    const times = (wrapper) => wrapper.findAllComponents(LocalTime).map((time) => time.props('datetime'));

    beforeEach(() => resetApollo());

    it('loads the message by its ID as a number', async () => {
        const wrapper = await mountView();

        expect(variablesOf(GetMessengerQueueMessageQuery)).toEqual({ id });
        expect(wrapper.text()).toContain('Loading…');
    });

    it('shows a message that hasn\'t been delivered', async () => {
        const message = queueMessage();
        const wrapper = await mountView(message);

        expect(wrapper.text()).toContain('Queue Message #' + id);
        expect(wrapper.text()).toContain('Queued');
        expect(wrapper.text()).toContain(message.messageClass);
        expect(wrapper.text()).toContain('Not yet delivered');
        expect(times(wrapper)).toEqual([ message.createdAt, message.availableAt ]);
    });

    it('shows when it was delivered', async () => {
        const message = queueMessage({ queueName: 'failed', deliveredAt: faker.date.recent().toISOString() });
        const wrapper = await mountView(message);

        expect(wrapper.text()).toContain('Failed');
        expect(wrapper.text()).not.toContain('Not yet delivered');
        expect(times(wrapper)).toEqual([ message.createdAt, message.availableAt, message.deliveredAt ]);
    });

    it('shows the name of a queue it doesn\'t know & a dash without a class', async () => {
        const wrapper = await mountView(queueMessage({ queueName: 'other-queue', messageClass: null }));

        expect(wrapper.text()).toContain('other-queue');
        expect(wrapper.get('.empty-value').text()).toBe('–');
    });

    it('says when the message isn\'t found', async () => {
        const wrapper = await mountView(null);

        expect(wrapper.text()).toContain('The record could not be found.');
    });

    it('says when the message can\'t be loaded & logs it', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = await mountView();
        rejectQuery(GetMessengerQueueMessageQuery);
        await flushPromises();

        expect(wrapper.text()).toContain('There was a problem loading this record.');
        expect(consoleError).toHaveBeenCalled();
    });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import PostmarkSuppression from '@/admin/user/component/postmark_suppression.vue';
import LocalTime from '@/common/local_time.vue';
import { GetEmailSuppressionQuery } from '@/admin/queries/user.query.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { normalizedText } from '@tests/helpers/wrapper';
import {
    refetchOf,
    rejectQuery,
    resetApollo,
    resolveQuery,
    variablesOf,
} from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const mountSuppression = (email = faker.internet.email()) => mount(PostmarkSuppression, {
    props: { email },
    global: { components: { ...adminGlobals.components, LocalTime } },
});

describe('PostmarkSuppression', () => {
    beforeEach(() => {
        resetApollo();
    });

    it('checks the email\'s status, & says so until it knows', () => {
        const email = faker.internet.email();
        const wrapper = mountSuppression(email);

        expect(variablesOf(GetEmailSuppressionQuery)).toEqual({ email });
        expect(wrapper.text()).toContain('Checking email deliverability status...');
    });

    it('says emails can be sent to the address when it isn\'t suppressed', async () => {
        const wrapper = mountSuppression();

        resolveQuery(GetEmailSuppressionQuery, { EmailSuppression: { suppressed: false } });
        await flushPromises();

        expect(wrapper.text()).toContain('Email deliverable');
    });

    it('says why emails can\'t be sent to a suppressed address, & links it in Postmark', async () => {
        const espUrl = faker.internet.url();
        const wrapper = mountSuppression();

        resolveQuery(GetEmailSuppressionQuery, { EmailSuppression: {
            suppressed: true,
            reasonHuman: 'Hard bounce',
            dateAdded: '2026-11-02T15:30:00+00:00',
            espUrl,
        } });
        await flushPromises();

        expect(normalizedText(wrapper)).toContain('Cannot Send Emails to this Address');
        expect(normalizedText(wrapper)).toContain('Reason: Hard bounce');
        expect(wrapper.get('a').attributes('href')).toBe(espUrl);
    });

    it('says it couldn\'t check when there\'s no status', async () => {
        const wrapper = mountSuppression();

        resolveQuery(GetEmailSuppressionQuery, { EmailSuppression: null });
        await flushPromises();

        expect(wrapper.text()).toContain('Unable to check email status.');
    });

    it('logs a failed check & says it couldn\'t check', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mountSuppression();

        rejectQuery(GetEmailSuppressionQuery, new Error('Network down'));
        await flushPromises();

        expect(wrapper.text()).toContain('Unable to check email status.');
        expect(consoleError).toHaveBeenCalled();
    });

    it('checks again when it\'s refreshed', () => {
        const wrapper = mountSuppression();

        wrapper.vm.refresh();

        expect(refetchOf(GetEmailSuppressionQuery)).toHaveBeenCalledOnce();
    });
});

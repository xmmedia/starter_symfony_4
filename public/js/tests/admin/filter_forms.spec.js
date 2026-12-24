import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FilterFormMessengerQueue from '@/admin/messenger_queue/component/filter_form.vue';
import FilterFormUser from '@/admin/user/component/filter_form.vue';
import { buttonByText, fieldByLabel } from '@tests/helpers/wrapper';

// the auth log's has its own spec, for its dates
describe.each([
    [ 'user list', FilterFormUser, { q: null, role: 'ALL', accountStatus: 'ALL' } ],
    [ 'messenger queue', FilterFormMessengerQueue, { queueName: 'ALL' } ],
])('the %s\'s filters', (name, component, filters) => {
    it('emits reset', async () => {
        const wrapper = mount(component, { props: { modelValue: filters } });

        await buttonByText(wrapper, 'Reset').trigger('click');

        expect(wrapper.emitted('reset')).toHaveLength(1);
    });
});

it('changes the user list\'s filters', async () => {
    const modelValue = reactive({ q: null, role: 'ALL', accountStatus: 'ALL' });
    const wrapper = mount(FilterFormUser, { props: { modelValue } });
    const q = faker.person.lastName();

    await fieldByLabel(wrapper, 'Search').setValue(q);
    await fieldByLabel(wrapper, 'Admin').setValue(true);
    await fieldByLabel(wrapper, 'Inactive').setValue(true);

    expect(modelValue).toEqual({ q, role: 'ADMIN', accountStatus: 'INACTIVE' });
});

it('changes the messenger queue\'s filter', async () => {
    const modelValue = reactive({ queueName: 'ALL' });
    const wrapper = mount(FilterFormMessengerQueue, { props: { modelValue } });

    await fieldByLabel(wrapper, 'Queued').setValue(true);

    expect(modelValue).toEqual({ queueName: 'default' });
});

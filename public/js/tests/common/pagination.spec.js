import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import Pagination from '@/common/pagination.vue';
import { createTestRouter } from '../helpers/router';

// the page numbers, as shown: the links & the current page
const pageNumbers = (wrapper) => wrapper.findAll('button, a, span')
    .map((el) => el.text())
    .filter((text) => /^\d+$/.test(text))
    .map(Number);

// the component uses the router even when it isn't linking to pages, as it always has one in the app
const mountPagination = async (options) => mount(Pagination, {
    ...options,
    global: {
        ...options.global,
        plugins: [ await createTestRouter([ 'user-list' ]), ...(options.global?.plugins ?? []) ],
    },
});

describe('Pagination', () => {
    it('shows nothing for a single page', async () => {
        const wrapper = await mountPagination({ props: { count: 30 } });

        expect(wrapper.html()).toBe('<!--v-if-->');
    });

    it('shows the pages around the current page', async () => {
        const wrapper = await mountPagination({
            props: { count: 300, offset: 150, itemsPerPage: 30 },
        });

        expect(pageNumbers(wrapper)).toEqual([ 4, 5, 6, 7, 8 ]);
        expect(wrapper.get('.border').text()).toBe('6');
    });

    it('shows the last pages at the end', async () => {
        const wrapper = await mountPagination({
            props: { count: 300, offset: 270, itemsPerPage: 30 },
        });

        expect(pageNumbers(wrapper)).toEqual([ 6, 7, 8, 9, 10 ]);
    });

    it('emits the offset of the clicked page', async () => {
        const wrapper = await mountPagination({
            props: { count: 300, itemsPerPage: 30 },
        });

        await wrapper.findAll('button').find((button) => '3' === button.text()).trigger('click');

        expect(wrapper.emitted('update:offset')).toEqual([ [ 60 ] ]);
    });

    it('emits the offset of the last page', async () => {
        const wrapper = await mountPagination({
            props: { count: 300, itemsPerPage: 30 },
        });

        await wrapper.findAll('button').find((button) => '>>' === button.text()).trigger('click');

        expect(wrapper.emitted('update:offset')).toEqual([ [ 270 ] ]);
    });

    it('moves with the arrow keys', async () => {
        const wrapper = await mountPagination({
            props: { count: 300, offset: 60, itemsPerPage: 30 },
            attachTo: document.body,
        });

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));

        expect(wrapper.emitted('update:offset')).toEqual([ [ 90 ], [ 30 ] ]);
    });

    it('links to the pages in router mode', async () => {
        const wrapper = await mountPagination({
            props: {
                count: 100,
                offset: 30,
                itemsPerPage: 30,
                routeName: 'user-list',
                routeQueryAdditions: { q: 'smith' },
            },
        });

        const next = wrapper.findAll('a').find((a) => '>' === a.text());

        expect(next.attributes('href')).toBe('/user-list?q=smith&offset=60');
    });
});

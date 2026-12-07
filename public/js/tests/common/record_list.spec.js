import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import RecordList from '@/common/record_list.vue';

const fakeItem = (overrides = {}) => ({
    id: faker.string.uuid(),
    name: faker.company.name(),
    status: faker.helpers.arrayElement([ 'Active', 'Inactive' ]),
    ...overrides,
});

const fakeItems = (count) => Array.from({ length: count }, () => fakeItem());

// the table (desktop) & the list (mobile) are both rendered, each with a row per item
const tableRows = (wrapper) => wrapper.findAll('table tbody tr.record_list-item');
const listRows = (wrapper) => wrapper.findAll('ul > li.record_list-item');

const selectAllCheckbox = (wrapper) => wrapper.get('input[type="checkbox"]');

// a click on a row's select cell, as the user makes it
const clickRow = (wrapper, index, options = {}) => tableRows(wrapper)[index].findAll('td')[0].trigger('click', options);

const mountList = (props = {}, options = {}) => mount(RecordList, {
    props: {
        headings: [ 'Name', 'Status' ],
        items: fakeItems(3),
        ...props,
    },
    slots: {
        col1: (slotProps) => slotProps.item.name,
        col2: (slotProps) => slotProps.item.status,
    },
    attachTo: document.body,
    ...options,
});

// a list whose selected keys are kept in the wrapper, as a parent's v-model:selected does
const mountSelectable = (props = {}, options = {}) => {
    const wrapper = mountList({
        selectable: true,
        itemKey: 'id',
        selected: [],
        'onUpdate:selected': (selected) => wrapper.setProps({ selected }),
        ...props,
    }, options);

    return wrapper;
};

describe('RecordList', () => {
    describe('showing the items', () => {
        it('shows the headings in the table', () => {
            const wrapper = mountList();

            expect(wrapper.findAll('table thead th').map((th) => th.text())).toEqual([ 'Name', 'Status' ]);
        });

        it('shows a row per item in the table & the list', () => {
            const items = fakeItems(3);
            const wrapper = mountList({ items });

            expect(tableRows(wrapper)).toHaveLength(3);
            expect(listRows(wrapper)).toHaveLength(3);
            expect(tableRows(wrapper)[1].text()).toContain(items[1].name);
        });

        it('shows the mobile heading before each value in the list', () => {
            const wrapper = mountList({ items: [ fakeItem() ] });

            const headings = listRows(wrapper)[0].findAll('.record_list-mobile_heading').map((el) => el.text());

            expect(headings).toEqual([ 'Name', 'Status' ]);
        });

        it('shows nothing but the headings without items', () => {
            const wrapper = mountList({ items: [] });

            expect(tableRows(wrapper)).toHaveLength(0);
            expect(listRows(wrapper)).toHaveLength(0);
        });

        it('uses the heading slots instead of the heading text', () => {
            const wrapper = mountList({}, { slots: { heading1: 'Who' } });

            expect(wrapper.findAll('table thead th')[0].text()).toBe('Who');
            expect(wrapper.findAll('table thead th')[1].text()).toBe('Status');
        });

        it('applies the cell classes to the headings & cells', () => {
            const wrapper = mountList({
                cellClasses: [ 'w-1/2', 'text-right' ],
                cellClassesFunction: (item, j) => (0 === j ? 'font-bold' : null),
            });

            expect(wrapper.findAll('table thead th')[1].classes()).toContain('text-right');
            expect(tableRows(wrapper)[0].findAll('td')[0].classes()).toEqual(expect.arrayContaining([ 'w-1/2', 'font-bold' ]));
        });

        it('applies the row classes to each row', () => {
            const items = fakeItems(2);
            const wrapper = mountList({
                items,
                rowClasses: (item) => (item.id === items[1].id ? 'record_list-item-overdue' : null),
            });

            expect(tableRows(wrapper)[0].classes()).not.toContain('record_list-item-overdue');
            expect(tableRows(wrapper)[1].classes()).toContain('record_list-item-overdue');
        });

        it('makes the headings sticky when asked', () => {
            const wrapper = mountList({ stickyHeadings: true });

            expect(wrapper.classes()).toContain('record_list-wrap-wrap-sticky');
        });

        it('replaces each row with its table row slot', () => {
            const wrapper = mountList({}, { slots: { tableRow: '<tr class="custom-row"><td>Custom</td></tr>' } });

            expect(wrapper.find('tr.custom-row').exists()).toBe(true);
            expect(tableRows(wrapper)).toHaveLength(0);
        });
    });

    describe('clicks & double-clicks', () => {
        it('emits cell-click with the item & the cell\'s index', async () => {
            const items = fakeItems(2);
            const wrapper = mountList({ items });

            await tableRows(wrapper)[1].findAll('td')[1].trigger('click');

            expect(wrapper.emitted('cell-click')).toHaveLength(1);
            expect(wrapper.emitted('cell-click')[0][0]).toEqual(items[1]);
            expect(wrapper.emitted('cell-click')[0][1]).toBe(1);
        });

        it('emits row-dblclick with the item on a double-click', async () => {
            const items = fakeItems(2);
            const wrapper = mountList({ items });

            await tableRows(wrapper)[0].findAll('td')[0].trigger('dblclick');

            expect(wrapper.emitted('row-dblclick')[0][0]).toEqual(items[0]);
        });

        it('doesn\'t emit row-dblclick for a double-click on a link in the row', async () => {
            const wrapper = mountList({}, {
                slots: { col1: '<a href="#">Open</a>' },
            });

            await tableRows(wrapper)[0].get('a').trigger('dblclick');

            expect(wrapper.emitted('row-dblclick')).toBeUndefined();
        });

        it('clears the text selection on a double-click', async () => {
            const removeAllRanges = vi.fn();
            vi.spyOn(window, 'getSelection').mockReturnValue({ removeAllRanges });
            const wrapper = mountList();

            await tableRows(wrapper)[0].findAll('td')[0].trigger('dblclick');

            expect(removeAllRanges).toHaveBeenCalled();
        });
    });

    describe('selecting', () => {
        it('has no checkboxes or select all when it isn\'t selectable', () => {
            const wrapper = mountList();

            expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
            expect(wrapper.text()).not.toContain('Select all');
        });

        it('shows the select all toolbar with the count when selectable', () => {
            const wrapper = mountSelectable({ selected: [] });

            expect(wrapper.get('label').text()).toBe('Select all');
            expect(wrapper.text()).toContain('0 selected');
        });

        it('requires an itemKey to select by', () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});

            expect(() => mountList({ selectable: true })).toThrow('itemKey is required');
        });

        it('selects an item when its cell is clicked', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items });

            await clickRow(wrapper, 1);

            expect(wrapper.props('selected')).toEqual([ items[1].id ]);
            expect(wrapper.text()).toContain('1 selected');
            expect(tableRows(wrapper)[1].classes()).toContain('record_list-item-selected');
        });

        it('deselects an item that\'s selected', async () => {
            const items = fakeItems(2);
            const wrapper = mountSelectable({ items, selected: [ items[0].id ] });

            await clickRow(wrapper, 0);

            expect(wrapper.props('selected')).toEqual([]);
        });

        it('selects the rows between the last one clicked & a shift-click', async () => {
            const items = fakeItems(5);
            const wrapper = mountSelectable({ items });

            await clickRow(wrapper, 1);
            await clickRow(wrapper, 3, { shiftKey: true });

            expect(wrapper.props('selected')).toEqual([ items[1].id, items[2].id, items[3].id ]);
        });

        it('selects the rows above a shift-click', async () => {
            const items = fakeItems(4);
            const wrapper = mountSelectable({ items });

            await clickRow(wrapper, 3);
            await clickRow(wrapper, 1, { shiftKey: true });

            expect(wrapper.props('selected')).toHaveLength(3);
            expect(wrapper.props('selected')).toEqual(expect.arrayContaining([ items[1].id, items[2].id, items[3].id ]));
        });

        it('selects only the clicked row without a shift-click', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items });

            await clickRow(wrapper, 0);
            await clickRow(wrapper, 2);

            expect(wrapper.props('selected')).toEqual([ items[0].id, items[2].id ]);
        });

        it('selects every item with select all, & none when it\'s unticked', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items });

            await selectAllCheckbox(wrapper).setValue(true);
            expect(wrapper.props('selected')).toEqual(items.map((item) => item.id));
            expect(wrapper.text()).toContain('3 selected');

            await selectAllCheckbox(wrapper).setValue(false);
            expect(wrapper.props('selected')).toEqual([]);
        });

        it('shows select all as indeterminate when only some are selected', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items });

            await clickRow(wrapper, 0);

            expect(selectAllCheckbox(wrapper).element.indeterminate).toBe(true);
            expect(selectAllCheckbox(wrapper).element.checked).toBe(false);
        });

        it('shows select all as ticked when every item is selected', async () => {
            const items = fakeItems(2);
            const wrapper = mountSelectable({ items, selected: items.map((item) => item.id) });

            expect(selectAllCheckbox(wrapper).element.checked).toBe(true);
            expect(selectAllCheckbox(wrapper).element.indeterminate).toBe(false);
        });

        it('labels each checkbox with selectLabel', () => {
            const items = fakeItems(1);
            const wrapper = mountSelectable({ items, selectLabel: (item) => 'Select ' + item.name });

            expect(tableRows(wrapper)[0].get('input').attributes('aria-label')).toBe('Select ' + items[0].name);
        });

        it('gives the selected items to the selectionActions slot', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items }, {
                slots: {
                    selectionActions: (slotProps) => `Actions for ${slotProps.selectedItems.length}`,
                },
            });

            await clickRow(wrapper, 2);

            expect(wrapper.text()).toContain('Actions for 1');
        });

        it('keeps each row with its item when the items change', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items, selected: [ items[2].id ] });

            await wrapper.setProps({ items: [ fakeItem(), ...items ] });

            expect(tableRows(wrapper)[3].classes()).toContain('record_list-item-selected');
        });

        it('drops the selection of items that are no longer listed', async () => {
            const items = fakeItems(3);
            const wrapper = mountSelectable({ items, selected: items.map((item) => item.id) });

            await wrapper.setProps({ items: items.slice(0, 2) });

            expect(wrapper.props('selected')).toEqual([ items[0].id, items[1].id ]);
        });

        it('clears the selection when it stops being selectable', async () => {
            const items = fakeItems(2);
            const wrapper = mountSelectable({ items, selected: [ items[0].id ] });

            await wrapper.setProps({ selectable: false });

            expect(wrapper.props('selected')).toEqual([]);
        });
    });
});

import { defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';

/**
 * The XState state addEditedWatcher() checks: `ready` unless given another.
 */
export const readyState = (value = 'ready') => ref({ matches: (match) => match === value });

/**
 * Runs a form's useForm() in a component's setup (useVuelidate() needs an instance) & returns what it gave.
 */
export const setUpForm = (useForm, ...args) => {
    let form;
    mount(defineComponent({
        setup () {
            form = useForm(...args);

            return () => null;
        },
    }));

    return form;
};

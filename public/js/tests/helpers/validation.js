/**
 * Runs a Vuelidate rule: a built-in or helpers.withAsync() validator ({ $validator }) or a plain function.
 */
export const validate = (rule, value, siblings = {}) => {
    const validator = 'function' === typeof rule ? rule : rule.$validator;

    return validator(value, siblings);
};

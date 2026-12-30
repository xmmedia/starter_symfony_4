import { csrfToken } from '@/common/csrf';

/**
 * Starts or exits impersonating a user. It's a POST with a CSRF token, so another site can't switch the user
 * (see switch_user in security.yaml).
 *
 * @param {string} username The user's email, or `_exit` to stop impersonating
 * @param {string|null} targetPath Where to go after. By default, the user's default page
 */
export const switchUser = (username, targetPath = null) => {
    const form = document.createElement('form');
    form.method = 'post';
    form.action = '/switch-user';

    const fields = { _switch_user: username, _csrf_token: csrfToken() };
    if (targetPath) {
        fields._target_path = targetPath;
    }

    Object.entries(fields).forEach(([ name, value ]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.append(input);
    });

    // a form has to be in the page to be submitted
    document.body.append(form);
    form.submit();
    form.remove();
};

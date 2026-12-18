import { ref } from 'vue';
import { required } from '@vuelidate/validators';
import { apolloClient } from '@/common/apollo';
import { GraphQlErrorCodes, getGraphQlErrorCode } from '@/common/lib';
import userValidation from '@/common/validation/user';
import { UserPasswordValid } from '@/user/queries/user.query.graphql';

/**
 * Checks the current password with the server when the form's submitted, not as it's typed: each wrong password
 * counts against the user's limit, so checking every keystroke would use it up. `valid` is the field's rule: false
 * for the password the server just said is wrong, until it's changed. `reset()` forgets it, so a submit asks the
 * server again (it may have been changed to that password since): call it before validating the form.
 */
export const useCurrentPasswordCheck = () => {
    const wrongPassword = ref(null);

    return {
        valid: (value) => null === wrongPassword.value || value !== wrongPassword.value,
        reset: () => {
            wrongPassword.value = null;
        },
        check: async (password) => {
            try {
                const { data: { UserPasswordValid: { valid } } } = await apolloClient.query({
                    query: UserPasswordValid,
                    variables: {
                        password,
                    },
                    fetchPolicy: 'no-cache',
                });

                if (!valid) {
                    wrongPassword.value = password;
                }

                return !!valid;
            } catch (e) {
                // too many wrong passwords: let the form submit, so the server's refusal says when to try again
                if (GraphQlErrorCodes.TOO_MANY_REQUESTS === getGraphQlErrorCode(e)) {
                    return true;
                }

                throw e;
            }
        },
    };
};

export default () => {
    const validations = userValidation();

    return {
        email: validations.email,
        currentPassword: {
            required,
        },
        newPassword: validations.password,
        repeatPassword: {
            required,
        },
        firstName: validations.firstName,
        lastName: validations.lastName,
        phoneNumber: validations.phoneNumber,
    };
};

<template>
    <PublicFormWrap>
        <template #heading>Password Reset</template>

        <Alert v-if="state.matches('changed')" type="success" class="max-w-lg my-8">
            Your password has been reset.
            <template #action>
                <RouterLink :to="{ name: 'login' }">Sign In</RouterLink>
            </template>
        </Alert>

        <form v-if="showForm" method="post" novalidate @submit.prevent="submit">
            <FormError :v="v$" />

            <FieldError v-if="invalidToken" class="mb-8">
                Your reset link is invalid or has expired.
                Please try clicking the button again or copying the link.
                Or you can <RouterLink :to="{ name: 'user-recover-initiate' }">try again</RouterLink>.
            </FieldError>
            <FieldError v-if="tokenExpired" class="mb-8">
                Your link has expired.
                Please try
                <RouterLink :to="{ name: 'user-recover-initiate' }">
                    requesting a new password reset link
                </RouterLink>.
            </FieldError>

            <div class="hidden">
                <label for="inputEmail">Email</label>
                <input id="inputEmail"
                       value=""
                       type="email"
                       name="email"
                       autocomplete="username">
            </div>

            <FieldPassword v-model="newPassword"
                           :v="v$.newPassword"
                           :show-help="true"
                           autocomplete="new-password"
                           icon-component="PublicIcon">New password</FieldPassword>
            <FieldPassword v-model="repeatPassword"
                           :v="v$.repeatPassword"
                           autocomplete="new-password"
                           icon-component="PublicIcon">New password again</FieldPassword>

            <FormButton :saving="state.matches('submitting')" wrapper-classes="form_button-wrap">
                Set Password
                <template #cancel>
                    <RouterLink :to="{ name: 'login' }" class="form-action">Return to Sign In</RouterLink>
                </template>
            </FormButton>
        </form>
    </PublicFormWrap>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useMachine } from '@xstate/vue';
import { createMachine } from 'xstate';
import { useVuelidate } from '@vuelidate/core';
import { useRouter } from 'vue-router';
import { useMutation } from '@vue/apollo-composable';
import { required, sameAs } from '@vuelidate/validators';
import { GraphQlErrorCodes, getGraphQlErrorCode, logUnexpectedError } from '@/common/lib';
import FieldPassword from '@/common/field_password_with_errors.vue';
import PublicFormWrap from '@/common/public_form_wrap.vue';
import { UserRecoverReset } from '@/user/queries/user.mutation.graphql';
import userValidation, { useRejectedPasswords } from '@/common/validation/user';

const router = useRouter();

const stateMachine = createMachine({
    id: 'component',
    initial: 'ready',
    states: {
        ready: {
            on: {
                SUBMIT: 'submitting',
            },
        },
        submitting: {
            on: {
                SUBMITTED: 'changed',
                ERROR: 'ready',
            },
        },
        changed: {
            type: 'final',
        },
    },
});
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const invalidToken = ref(false);
const tokenExpired = ref(false);
const newPassword = ref(null);
const repeatPassword = ref(null);

const { allowed, reject: rejectPassword } = useRejectedPasswords();
const v$ = useVuelidate({
    newPassword: {
        ...userValidation().password,
        allowed,
    },
    repeatPassword: {
        required,
        sameAs: sameAs(newPassword),
    },
}, { newPassword, repeatPassword });

const showForm = computed(() => !state.value.matches('changed'));

const submit = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: 'SUBMIT' });

    if (!await v$.value.$validate()) {
        sendEvent({ type: 'ERROR' });
        window.scrollTo(0, 0);

        return;
    }

    try {
        const { mutate: sendRecoverReset } = useMutation(UserRecoverReset);
        await sendRecoverReset({
            newPassword: newPassword.value,
        });

        newPassword.value = null;
        repeatPassword.value = null;
        invalidToken.value = false;
        tokenExpired.value = false;
        v$.value.$reset();

        sendEvent({ type: 'SUBMITTED' });

        setTimeout(() => {
            router.push({ name: 'login' });
        }, 5000);
    } catch (e) {
        const showError = () => {
            alert('There was a problem saving your password. Please try again later.');
        };

        const code = getGraphQlErrorCode(e);
        if (GraphQlErrorCodes.NOT_FOUND === code) {
            invalidToken.value = true;
        } else if (GraphQlErrorCodes.LINK_EXPIRED === code) {
            tokenExpired.value = true;
        } else if (GraphQlErrorCodes.PASSWORD_NOT_ALLOWED === code) {
            rejectPassword(newPassword.value);
        } else {
            logUnexpectedError(e);
            showError();
        }

        sendEvent({ type: 'ERROR' });
        window.scrollTo(0, 0);
    }
};
</script>

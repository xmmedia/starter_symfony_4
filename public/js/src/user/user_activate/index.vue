<template>
    <PublicFormWrap>
        <template #heading>Activate Account</template>

        <Alert v-if="state.matches('verified')" type="success" class="max-w-lg my-8">
            Your account is now active.
            <template #action>
                <RouterLink :to="{ name: 'login' }">Sign In</RouterLink>
            </template>
        </Alert>

        <form v-if="showForm" method="post" novalidate @submit.prevent="submit">
            <FormError :v="v$" />
            <FieldError v-if="invalidToken" class="mb-8">
                Your activation link is invalid.
                Please try clicking the button again or copying the link.
                If you've already set your password, you can
                <RouterLink :to="{ name: 'login' }">sign in</RouterLink>.
            </FieldError>
            <FieldError v-if="tokenExpired" class="mb-8">
                Your link has expired. Please contact an administrator.
            </FieldError>

            <div :class="{ 'form-subheading' : !v$.$error && !invalidToken && !tokenExpired }">
                To activate your account, enter a password below.
            </div>

            <div class="hidden">
                <label for="inputEmail">Email</label>
                <input id="inputEmail"
                       type="email"
                       name="email"
                       autocomplete="username">
            </div>

            <FieldPassword v-model="password"
                           :v="v$.password"
                           :show-help="true"
                           autocomplete="new-password"
                           icon-component="PublicIcon" />
            <FieldPassword v-model="repeatPassword"
                           :v="v$.repeatPassword"
                           autocomplete="new-password"
                           icon-component="PublicIcon">Password again</FieldPassword>

            <FormButton :saving="state.matches('submitting')"
                        :cancel-to="{ name: 'login' }"
                        wrapper-classes="form_button-wrap">
                Activate
                <template #cancel>
                    <RouterLink :to="{ name: 'login' }" class="form-action">Sign In</RouterLink>
                </template>
                <template #saving>Activating…</template>
            </FormButton>
        </form>
    </PublicFormWrap>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRootStore } from '@/user/stores/root';
import { useMachine } from '@xstate/vue';
import { createMachine } from 'xstate';
import { useVuelidate } from '@vuelidate/core';
import { useRouter } from 'vue-router';
import { required, sameAs } from '@vuelidate/validators';
import FieldPassword from '@/common/field_password_with_errors.vue';
import { UserActivate } from '@/user/queries/user.mutation.graphql';
import userValidation, { useRejectedPasswords } from '@/common/validation/user';
import { GraphQlErrorCodes, getGraphQlErrorCode, logUnexpectedError } from '@/common/lib';
import { useMutation } from '@vue/apollo-composable';
import PublicFormWrap from '@/common/public_form_wrap.vue';

const router = useRouter();
const rootStore = useRootStore();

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
                SUBMITTED: 'verified',
                ERROR: 'ready',
            },
        },
        verified: {
            type: 'final',
        },
    },
});
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const invalidToken = ref(false);
const tokenExpired = ref(false);
const password = ref(null);
const repeatPassword = ref(null);

const showForm = computed(() => !state.value.matches('verified'));

const { allowed, reject: rejectPassword } = useRejectedPasswords();
const v$ = useVuelidate({
    password: {
        ...userValidation().password,
        allowed,
    },
    repeatPassword: {
        required,
        sameAs: sameAs(password),
    },
}, { password, repeatPassword });

onMounted(() => {
    if (rootStore.loggedIn) {
        router.replace({ name: 'login' });
    }
});

async function submit () {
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
        const { mutate: sendUserActivate } = useMutation(UserActivate);
        await sendUserActivate({
            password: password.value,
        });

        password.value = null;
        repeatPassword.value = null;
        invalidToken.value = false;
        tokenExpired.value = false;

        sendEvent({ type: 'SUBMITTED' });

        setTimeout(() => {
            router.push({ name: 'login' });
        }, 5000);

    } catch (e) {
        const code = getGraphQlErrorCode(e);
        if (GraphQlErrorCodes.NOT_FOUND === code) {
            invalidToken.value = true;
        } else if (GraphQlErrorCodes.LINK_EXPIRED === code) {
            tokenExpired.value = true;
        } else if (GraphQlErrorCodes.PASSWORD_NOT_ALLOWED === code) {
            rejectPassword(password.value);
        } else {
            logUnexpectedError(e);
            showError();
        }

        sendEvent({ type: 'ERROR' });
        window.scrollTo(0, 0);
    }

    function showError () {
        alert('There was a problem activating your account. Please try again later.');
    }
}
</script>

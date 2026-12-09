import { UI_SEEN_KEY } from "./mode-preferences.js";
import { readHostOptions } from "./host-options.js";
export const ONBOARDING_KEY = 'dsh-kline:onboarding-version:v2';
export const FIRST_RUN_PENDING_KEY = 'dsh-kline:first-run-pending:v1';
let existingUser;
export function hasPreviousUsage(storage) {
    try {
        if (storage.getItem('dsh_kline_welcome_seen_v1') === '1')
            return true;
        // The launcher may save an empty conversation while Python is preparing.
        // A market-requested refresh must not turn that into evidence of prior use.
        if (storage.getItem(FIRST_RUN_PENDING_KEY) === '1')
            return false;
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i) || '';
            if (key.startsWith('dsh-kline:conversation:') || key === 'dsh-kline.workspace.v1')
                return true;
        }
    }
    catch { }
    return false;
}
// Capture before the launcher writes any new conversation data.
export function captureOnboarding(storage = globalThis.localStorage) {
    existingUser ??= hasPreviousUsage(storage);
    try {
        if (!existingUser && !storage.getItem(UI_SEEN_KEY))
            storage.setItem(FIRST_RUN_PENDING_KEY, '1');
    }
    catch { }
}
export function onboardingKind(storage = globalThis.localStorage, host = readHostOptions()) {
    // A host that runs its own first-run experience suppresses both dialogs
    // without touching the storage: nothing is written, so a later standalone
    // run still sees the same state.
    if (host?.onboarding === 'off')
        return 'none';
    captureOnboarding(storage);
    return classifyOnboarding(storage, existingUser === true);
}
export function classifyOnboarding(storage, previousUsage) {
    try {
        if (storage.getItem(UI_SEEN_KEY))
            return 'none';
        return previousUsage ? 'upgrade' : 'first';
    }
    catch {
        return 'none';
    }
}
export function acknowledgeOnboarding(storage = globalThis.localStorage) {
    try {
        storage.setItem(UI_SEEN_KEY, '1');
        storage.setItem(ONBOARDING_KEY, '0.2.0');
        storage.setItem('dsh_kline_welcome_seen_v1', '1');
        storage.removeItem(FIRST_RUN_PENDING_KEY);
    }
    catch { }
}

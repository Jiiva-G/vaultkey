import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updatePassword,
    EmailAuthProvider,
    reauthenticateWithCredential,
    sendPasswordResetEmail,
    updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import cryptoService from '../services/crypto';

/**
 * Session model
 * - Firebase keeps the account signed in across restarts.
 * - The vault encryption key lives ONLY in memory. Closing the app, reloading the page,
 *   auto-lock or "Lock" drops it, and the user unlocks again with the master password.
 */

const AuthContext = createContext(null);
const MAX_UNLOCK_ATTEMPTS = 5;

export function useAuth() {
    return useContext(AuthContext);
}

export function validatePasswordStrength(password) {
    if (password.length < 12) {
        throw new Error('Master password must be at least 12 characters long.');
    }
    const variety = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(password)).length;
    if (variety < 3) {
        throw new Error('Use at least 3 of: uppercase, lowercase, numbers, symbols.');
    }
}

function friendlyError(error) {
    const messages = {
        'auth/email-already-in-use': 'An account with this email already exists.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/user-not-found': 'No account found with this email.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/weak-password': 'Password is too weak.',
        'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
        'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
        'auth/invalid-credential': 'Incorrect email or password.',
        'auth/requires-recent-login': 'For your security, sign in again and retry.',
    };
    return new Error(messages[error?.code] || error?.message || 'Something went wrong.');
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [encryptionKey, setEncryptionKey] = useState(null);
    const [loading, setLoading] = useState(true);
    const failedUnlocks = useRef(0);

    useEffect(() => {
        // Remove keys persisted by older versions of the app.
        try {
            sessionStorage.removeItem('encryptionKey');
            sessionStorage.removeItem('userSalt');
        } catch { /* ignore */ }

        return onAuthStateChanged(auth, user => {
            setCurrentUser(user);
            if (!user) setEncryptionKey(null);
            setLoading(false);
        });
    }, []);

    async function fetchUserDoc(uid) {
        const snap = await getDoc(doc(db, 'users', uid));
        if (!snap.exists()) throw new Error('Vault data not found for this account.');
        return snap.data();
    }

    async function register(email, password, name) {
        try {
            validatePasswordStrength(password);

            const salt = cryptoService.generateSalt();
            const key = await cryptoService.deriveKey(password, salt);
            const recoveryKey = cryptoService.generateRecoveryKey();
            const recoveryBlob = await cryptoService.encryptMasterKey(key, recoveryKey);

            const { user } = await createUserWithEmailAndPassword(auth, email, password);
            if (name) await updateProfile(user, { displayName: name });

            const encryptedVault = await cryptoService.encrypt(
                { entries: [], version: 1, createdAt: new Date().toISOString() },
                key
            );

            await setDoc(doc(db, 'users', user.uid), {
                name: name || '',
                email,
                salt: cryptoService.arrayBufferToBase64(salt),
                encryptedVault,
                recoveryBlob,
                lastUpdated: serverTimestamp(),
                version: 1,
            });

            setCurrentUser(user);
            setEncryptionKey(key);
            return { success: true, user, recoveryKey };
        } catch (error) {
            throw friendlyError(error);
        }
    }

    /** Sign in with email + master password and unlock the vault. */
    async function login(email, masterPassword) {
        let user;
        try {
            ({ user } = await signInWithEmailAndPassword(auth, email, masterPassword));
        } catch (error) {
            throw friendlyError(error);
        }

        const data = await fetchUserDoc(user.uid);
        const key = await cryptoService.deriveKey(masterPassword, cryptoService.base64ToArrayBuffer(data.salt));
        try {
            await cryptoService.decrypt(data.encryptedVault, key);
        } catch {
            // Account password was reset by email; the vault is still locked with the old key.
            setCurrentUser(user);
            return { success: true, requiresRecovery: true };
        }

        if (!data.email) {
            await updateDoc(doc(db, 'users', user.uid), { email, lastLogin: serverTimestamp() });
        }
        failedUnlocks.current = 0;
        setCurrentUser(user);
        setEncryptionKey(key);
        return { success: true };
    }

    /** Unlock a signed-in but locked session with the master password. */
    async function unlock(masterPassword) {
        const user = auth.currentUser;
        if (!user) throw new Error('Your session has ended. Please sign in again.');

        const data = await fetchUserDoc(user.uid);
        const key = await cryptoService.deriveKey(masterPassword, cryptoService.base64ToArrayBuffer(data.salt));
        try {
            await cryptoService.decrypt(data.encryptedVault, key);
        } catch {
            failedUnlocks.current += 1;
            if (failedUnlocks.current >= MAX_UNLOCK_ATTEMPTS) {
                failedUnlocks.current = 0;
                await logout();
                throw new Error('Too many incorrect attempts. You have been signed out for your security.');
            }
            const left = MAX_UNLOCK_ATTEMPTS - failedUnlocks.current;
            throw new Error(`Incorrect master password. ${left} attempt${left === 1 ? '' : 's'} left.`);
        }
        failedUnlocks.current = 0;
        setEncryptionKey(key);
    }

    /** Drop the in-memory key. The account stays signed in. */
    const lock = useCallback(() => {
        setEncryptionKey(null);
    }, []);

    async function logout() {
        setEncryptionKey(null);
        try {
            await signOut(auth);
        } catch (error) {
            console.error('Logout error:', error);
        }
        setCurrentUser(null);
    }

    async function changeMasterPassword(oldPassword, newPassword) {
        const user = auth.currentUser;
        if (!user) throw new Error('No user signed in.');
        validatePasswordStrength(newPassword);
        if (oldPassword === newPassword) throw new Error('The new password must be different.');

        try {
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, oldPassword));
        } catch (error) {
            if (['auth/wrong-password', 'auth/invalid-credential'].includes(error.code)) {
                throw new Error('Current master password is incorrect.');
            }
            throw friendlyError(error);
        }

        const data = await fetchUserDoc(user.uid);
        const oldKey = await cryptoService.deriveKey(oldPassword, cryptoService.base64ToArrayBuffer(data.salt));
        let vault;
        try {
            vault = await cryptoService.decrypt(data.encryptedVault, oldKey);
        } catch {
            throw new Error('Could not decrypt your vault with the current password.');
        }

        const newSalt = cryptoService.generateSalt();
        const newKey = await cryptoService.deriveKey(newPassword, newSalt);
        const newRecoveryKey = cryptoService.generateRecoveryKey();

        await updateDoc(doc(db, 'users', user.uid), {
            salt: cryptoService.arrayBufferToBase64(newSalt),
            encryptedVault: await cryptoService.encrypt(vault, newKey),
            recoveryBlob: await cryptoService.encryptMasterKey(newKey, newRecoveryKey),
            lastUpdated: serverTimestamp(),
        });
        await updatePassword(user, newPassword);

        setEncryptionKey(newKey);
        return { success: true, newRecoveryKey };
    }

    async function resetPassword(email) {
        try {
            await sendPasswordResetEmail(auth, email);
            return { success: true };
        } catch (error) {
            throw friendlyError(error);
        }
    }

    /**
     * Restore vault access with the recovery key after the account password was reset.
     * `accountPassword` must be the password the user currently signs in with; the vault
     * is re-encrypted with it so sign-in and vault password stay the same.
     */
    async function recoverVault(recoveryKey, accountPassword) {
        const user = auth.currentUser;
        if (!user) throw new Error('Sign in to your account first. If you forgot your password, reset it by email.');
        validatePasswordStrength(accountPassword);

        try {
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, accountPassword));
        } catch (error) {
            if (['auth/wrong-password', 'auth/invalid-credential'].includes(error.code)) {
                throw new Error('That is not your current account password. Enter the password you just signed in with.');
            }
            throw friendlyError(error);
        }

        const data = await fetchUserDoc(user.uid);
        if (!data.recoveryBlob) throw new Error('No recovery key is set up for this account.');

        let vault;
        try {
            const oldKey = await cryptoService.decryptMasterKey(data.recoveryBlob, recoveryKey);
            vault = await cryptoService.decrypt(data.encryptedVault, oldKey);
        } catch {
            throw new Error('Recovery key is not valid. Check it and try again.');
        }

        const newSalt = cryptoService.generateSalt();
        const newKey = await cryptoService.deriveKey(accountPassword, newSalt);
        const newRecoveryKey = cryptoService.generateRecoveryKey();

        await updateDoc(doc(db, 'users', user.uid), {
            salt: cryptoService.arrayBufferToBase64(newSalt),
            encryptedVault: await cryptoService.encrypt(vault, newKey),
            recoveryBlob: await cryptoService.encryptMasterKey(newKey, newRecoveryKey),
            lastUpdated: serverTimestamp(),
        });

        setEncryptionKey(newKey);
        return { success: true, newRecoveryKey };
    }

    async function deleteAccount(password) {
        const user = auth.currentUser;
        if (!user) throw new Error('No user signed in.');
        try {
            await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
        } catch (error) {
            if (['auth/wrong-password', 'auth/invalid-credential'].includes(error.code)) {
                throw new Error('Incorrect master password.');
            }
            throw friendlyError(error);
        }
        await deleteDoc(doc(db, 'users', user.uid));
        await user.delete();
        setEncryptionKey(null);
        setCurrentUser(null);
        return { success: true };
    }

    const value = {
        currentUser,
        encryptionKey,
        loading,
        isAuthenticated: Boolean(currentUser && encryptionKey),
        isLocked: Boolean(currentUser && !encryptionKey),
        displayName: currentUser?.displayName || currentUser?.email?.split('@')[0] || '',
        login,
        unlock,
        lock,
        register,
        logout,
        changeMasterPassword,
        resetPassword,
        recoverVault,
        deleteAccount,
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
}

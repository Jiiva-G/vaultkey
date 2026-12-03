/**
 * Crypto Service - Client-Side Encryption Utilities
 * 
 * Provides AES-256-GCM encryption with PBKDF2 key derivation
 * All encryption happens client-side for zero-knowledge security
 */

const PBKDF2_ITERATIONS = 100000;
const SALT_LENGTH = 16; // 128 bits
const IV_LENGTH = 12; // 96 bits for GCM
const KEY_LENGTH = 256; // bits
const RECOVERY_ITERATIONS = 200000; // Higher iterations for recovery key which might be shorter/human-typed

/**
 * Generate a random recovery key (formatted string)
 * Schema: RK-XXXX-XXXX-XXXX-XXXX (20 chars of entropy)
 */
export function generateRecoveryKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Base32-like (no I,1,O,0)
    const segments = 4;
    const segmentLength = 4;
    let key = 'RK';

    const randomValues = new Uint32Array(segments * segmentLength);
    crypto.getRandomValues(randomValues);

    for (let i = 0; i < segments; i++) {
        key += '-';
        for (let j = 0; j < segmentLength; j++) {
            key += chars.charAt(randomValues[i * segmentLength + j] % chars.length);
        }
    }
    return key;
}

/**
 * Encrypt the Master Key with the Recovery Key
 * @param {CryptoKey} masterKey - The actual key used to decrypt the vault
 * @param {string} recoveryKey - The string key the user types
 * @returns {Promise<string>} Base64 blob containing salt + iv + ciphertext
 */
export async function encryptMasterKey(masterKey, recoveryKey) {
    // 1. Export Master Key to raw bytes
    const masterKeyRaw = await crypto.subtle.exportKey('raw', masterKey);

    // 2. Generate Salt for Recovery Key derivation
    const salt = generateSalt();

    // 3. Derive Key from Recovery Key String
    const wrappingKey = await deriveWrappingKey(recoveryKey, salt);

    // 4. Encrypt (Wrap) the Master Key
    const iv = generateIV();
    const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv },
        wrappingKey,
        masterKeyRaw
    );

    // 5. Combine: Salt (16) + IV (12) + Ciphertext
    const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
    combined.set(salt, 0);
    combined.set(iv, salt.length);
    combined.set(new Uint8Array(ciphertext), salt.length + iv.length);

    return arrayBufferToBase64(combined);
}

/**
 * Decrypt the Master Key using the Recovery Key
 * @param {string} recoveryBlob - Base64 encoded blob
 * @param {string} recoveryKey - The string key the user types
 * @returns {Promise<CryptoKey>} The restored Master Key
 */
export async function decryptMasterKey(recoveryBlob, recoveryKey) {
    try {
        const combined = base64ToArrayBuffer(recoveryBlob);

        // Extract parts
        const salt = combined.slice(0, SALT_LENGTH);
        const iv = combined.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
        const ciphertext = combined.slice(SALT_LENGTH + IV_LENGTH);

        // Derive Wrapping Key
        const wrappingKey = await deriveWrappingKey(recoveryKey, salt);

        // Decrypt Master Key Raw Bytes
        const masterKeyRaw = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: iv },
            wrappingKey,
            ciphertext
        );

        // Import Master Key back to CryptoKey
        return await crypto.subtle.importKey(
            'raw',
            masterKeyRaw,
            { name: 'AES-GCM', length: KEY_LENGTH },
            true, // Extractable (needed to store in session or use)
            ['encrypt', 'decrypt']
        );
    } catch (error) {
        console.error('Master Key recovery failed:', error);
        throw new Error('Invalid Recovery Key or Corrupted Data');
    }
}

/**
 * Internal: Derive a key for wrapping/unwrapping
 */
async function deriveWrappingKey(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        'PBKDF2',
        false,
        ['deriveKey']
    );

    return crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt,
            iterations: RECOVERY_ITERATIONS,
            hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: KEY_LENGTH },
        false,
        ['encrypt', 'decrypt']
    );
}


/**
 * Generate a random salt for key derivation
 * @returns {Uint8Array} Random salt
 */
export function generateSalt() {
    return crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
}

/**
 * Generate a random IV for encryption
 * @returns {Uint8Array} Random IV
 */
export function generateIV() {
    return crypto.getRandomValues(new Uint8Array(IV_LENGTH));
}

/**
 * Derive encryption key from master password using PBKDF2
 * @param {string} masterPassword - User's master password
 * @param {Uint8Array} salt - Salt for key derivation
 * @returns {Promise<CryptoKey>} Derived encryption key
 */
export async function deriveKey(masterPassword, salt) {
    try {
        // Convert password to key material
        const encoder = new TextEncoder();
        const passwordBuffer = encoder.encode(masterPassword);

        const keyMaterial = await crypto.subtle.importKey(
            'raw',
            passwordBuffer,
            'PBKDF2',
            false,
            ['deriveBits', 'deriveKey']
        );

        // Derive key using PBKDF2
        const key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: PBKDF2_ITERATIONS,
                hash: 'SHA-256'
            },
            keyMaterial,
            {
                name: 'AES-GCM',
                length: KEY_LENGTH
            },
            true, // extractable - allows export for session storage
            ['encrypt', 'decrypt']
        );

        return key;
    } catch (error) {
        console.error('Key derivation failed:', error);
        throw new Error('Failed to derive encryption key');
    }
}

/**
 * Encrypt data using AES-256-GCM
 * @param {string|object} data - Data to encrypt
 * @param {CryptoKey} key - Encryption key
 * @returns {Promise<string>} Base64-encoded ciphertext with IV prepended
 */
export async function encrypt(data, key) {
    try {
        // Convert data to string if it's an object
        const plaintext = typeof data === 'string' ? data : JSON.stringify(data);
        const encoder = new TextEncoder();
        const plaintextBuffer = encoder.encode(plaintext);

        // Generate random IV
        const iv = generateIV();

        // Encrypt
        const ciphertext = await crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            key,
            plaintextBuffer
        );

        // Combine IV + ciphertext
        const combined = new Uint8Array(iv.length + ciphertext.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(ciphertext), iv.length);

        // Return as base64
        return arrayBufferToBase64(combined);
    } catch (error) {
        console.error('Encryption failed:', error);
        throw new Error('Failed to encrypt data');
    }
}

/**
 * Decrypt data using AES-256-GCM
 * @param {string} encryptedData - Base64-encoded ciphertext with IV
 * @param {CryptoKey} key - Decryption key
 * @returns {Promise<object|string>} Decrypted data
 */
export async function decrypt(encryptedData, key) {
    try {
        // Decode from base64
        const combined = base64ToArrayBuffer(encryptedData);

        // Extract IV and ciphertext
        const iv = combined.slice(0, IV_LENGTH);
        const ciphertext = combined.slice(IV_LENGTH);

        // Decrypt
        const plaintextBuffer = await crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            key,
            ciphertext
        );

        // Convert to string
        const decoder = new TextDecoder();
        const plaintext = decoder.decode(plaintextBuffer);

        // Try to parse as JSON, otherwise return as string
        try {
            return JSON.parse(plaintext);
        } catch {
            return plaintext;
        }
    } catch (error) {
        console.error('Decryption failed:', error);
        throw new Error('Failed to decrypt data - incorrect password or corrupted data');
    }
}

/**
 * Convert ArrayBuffer to Base64 string
 * @param {ArrayBuffer|Uint8Array} buffer - Buffer to convert
 * @returns {string} Base64 string
 */
export function arrayBufferToBase64(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/**
 * Convert Base64 string to Uint8Array
 * @param {string} base64 - Base64 string
 * @returns {Uint8Array} Decoded buffer
 */
export function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

const cryptoService = {
    generateSalt,
    deriveKey,
    encrypt,
    decrypt,
    arrayBufferToBase64,
    base64ToArrayBuffer,
    generateRecoveryKey,
    encryptMasterKey,
    decryptMasterKey
};

export default cryptoService;

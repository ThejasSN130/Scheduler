import { useState } from "react";
import { Fingerprint, LockKeyhole, Sparkles } from "lucide-react";

const STORAGE_KEY = "ana.devicePasskey";
const RP_ID = window.location.hostname;

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

function readStoredPasskey() {
  const value = localStorage.getItem(STORAGE_KEY);
  if (!value) return null;

  const passkey = JSON.parse(value);
  if (!passkey.id || !passkey.publicKey || ![-7, -257].includes(passkey.algorithm)) {
    throw new Error("The saved device passkey is invalid. Clear this browser's ANA device passkey to set it up again.");
  }
  return passkey;
}

function readDerLength(bytes, offset) {
  const first = bytes[offset];
  if (first < 0x80) return { length: first, offset: offset + 1 };
  const byteCount = first & 0x7f;
  if (!byteCount || byteCount > 2 || offset + byteCount >= bytes.length) {
    throw new Error("The device returned an invalid passkey signature.");
  }
  let length = 0;
  for (let index = 0; index < byteCount; index += 1) {
    length = (length << 8) | bytes[offset + 1 + index];
  }
  return { length, offset: offset + byteCount + 1 };
}

function derToRawSignature(signature) {
  const bytes = new Uint8Array(signature);
  if (bytes.length === 64) return bytes;
  if (bytes[0] !== 0x30) throw new Error("The device returned an invalid passkey signature.");

  let cursor = readDerLength(bytes, 1);
  const sequenceEnd = cursor.offset + cursor.length;
  const raw = new Uint8Array(64);
  for (let index = 0; index < 2; index += 1) {
    if (bytes[cursor.offset] !== 0x02) throw new Error("The device returned an invalid passkey signature.");
    cursor = readDerLength(bytes, cursor.offset + 1);
    let start = cursor.offset;
    let length = cursor.length;
    while (length > 32 && bytes[start] === 0) {
      start += 1;
      length -= 1;
    }
    if (length > 32 || start + length > bytes.length) {
      throw new Error("The device returned an invalid passkey signature.");
    }
    raw.set(bytes.subarray(start, start + length), index * 32 + 32 - length);
    cursor = { offset: cursor.offset + cursor.length };
  }
  if (cursor.offset !== sequenceEnd) throw new Error("The device returned an invalid passkey signature.");
  return raw;
}

async function createDevicePasskey() {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { id: RP_ID, name: "ANA" },
      user: {
        id: randomBytes(16),
        name: "ANA device user",
        displayName: "ANA",
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "discouraged",
        userVerification: "required",
      },
      timeout: 60000,
      attestation: "none",
    },
  });

  if (!credential || !credential.response.getPublicKey || !credential.response.getPublicKeyAlgorithm) {
    throw new Error("This browser cannot store a device passkey for ANA. Try a current version of Chrome, Edge, or Safari.");
  }
  const algorithm = credential.response.getPublicKeyAlgorithm();
  const publicKey = credential.response.getPublicKey();
  if (!publicKey || ![-7, -257].includes(algorithm)) {
    throw new Error("Your device returned an unsupported passkey type.");
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    id: bytesToBase64Url(credential.rawId),
    publicKey: bytesToBase64Url(publicKey),
    algorithm,
  }));
}

async function verifyDevicePasskey(passkey) {
  const challenge = randomBytes(32);
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: RP_ID,
      allowCredentials: [{ type: "public-key", id: base64UrlToBytes(passkey.id) }],
      userVerification: "required",
      timeout: 60000,
    },
  });
  if (!credential || bytesToBase64Url(credential.rawId) !== passkey.id) {
    throw new Error("The selected device passkey does not match this browser's ANA passkey.");
  }

  const clientDataBytes = new Uint8Array(credential.response.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes));
  if (
    clientData.type !== "webauthn.get"
    || clientData.challenge !== bytesToBase64Url(challenge)
    || clientData.origin !== window.location.origin
    || clientData.crossOrigin === true
  ) {
    throw new Error("The device returned a passkey response for a different request.");
  }

  const authenticatorData = new Uint8Array(credential.response.authenticatorData);
  if (authenticatorData.length < 37) throw new Error("The device returned incomplete passkey data.");
  const expectedRpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(RP_ID)));
  if (expectedRpIdHash.some((byte, index) => byte !== authenticatorData[index])) {
    throw new Error("The passkey is registered for a different website.");
  }
  const flags = authenticatorData[32];
  if ((flags & 0x01) === 0 || (flags & 0x04) === 0) {
    throw new Error("Confirm your identity on the device to unlock ANA.");
  }

  const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataBytes));
  const signedData = new Uint8Array(authenticatorData.length + clientDataHash.length);
  signedData.set(authenticatorData);
  signedData.set(clientDataHash, authenticatorData.length);
  const importAlgorithm = passkey.algorithm === -7
    ? { name: "ECDSA", namedCurve: "P-256" }
    : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const publicKey = await crypto.subtle.importKey(
    "spki",
    base64UrlToBytes(passkey.publicKey),
    importAlgorithm,
    false,
    ["verify"],
  );
  const verifyAlgorithm = passkey.algorithm === -7
    ? { name: "ECDSA", hash: "SHA-256" }
    : "RSASSA-PKCS1-v1_5";
  const signature = passkey.algorithm === -7
    ? derToRawSignature(credential.response.signature)
    : credential.response.signature;
  const verified = await crypto.subtle.verify(verifyAlgorithm, publicKey, signature, signedData);
  if (!verified) throw new Error("The device could not verify this passkey. Try again.");
}

function supportsDevicePasskeys() {
  return window.isSecureContext
    && "PublicKeyCredential" in window
    && Boolean(window.crypto && window.crypto.subtle)
    && Boolean(navigator.credentials);
}

export default function DeviceUnlockGate({ onUnlock }) {
  const [passkey, setPasskey] = useState(() => {
    try {
      return readStoredPasskey();
    } catch {
      return null;
    }
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const supported = supportsDevicePasskeys();

  async function handleUnlock() {
    setError("");
    setBusy(true);
    try {
      if (passkey) {
        await verifyDevicePasskey(passkey);
      } else {
        await createDevicePasskey();
        setPasskey(readStoredPasskey());
      }
      onUnlock();
    } catch (requestError) {
      setError(requestError.name === "NotAllowedError"
        ? "Device verification was canceled or timed out. Try again."
        : requestError.message || "Device verification failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="device-gate">
      <section className="device-gate-card">
        <div className="device-gate-mark"><Sparkles size={24} /></div>
        <div className="panel-eyebrow">ANA / PERSONAL COMMAND CENTER</div>
        <h1>{passkey ? "Welcome back" : "Set up device unlock"}</h1>
        <p className="device-gate-copy">
          {passkey
            ? "Verify with this device to open your planner."
            : "Create a passkey on this device to unlock your planner."}
        </p>
        <button className="button-primary device-gate-button" onClick={handleUnlock} disabled={!supported || busy}>
          {passkey ? <Fingerprint size={17} /> : <LockKeyhole size={17} />}
          {busy ? "Verifying..." : passkey ? "Unlock ANA" : "Set up device passkey"}
        </button>
        {!supported && <p className="device-gate-error">Device passkeys require a supported browser and a secure connection (HTTPS or localhost).</p>}
        {error && <p className="device-gate-error" role="alert">{error}</p>}
        <p className="device-gate-note">
          Your device may use face recognition, a fingerprint, or its PIN. ANA never receives or stores face images.
          This is a local browser lock only; it does not protect the app's API or database.
        </p>
      </section>
    </main>
  );
}

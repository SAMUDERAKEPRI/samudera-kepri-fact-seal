import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_RECIPIENTS = 50;
const MAX_MULTICAST_BATCH = 500;
const MAX_TITLE_LENGTH = 80;
const MAX_BODY_LENGTH = 200;
const MAX_META_ID_LENGTH = 128;
const MIN_FCM_TOKEN_LENGTH = 10;

const INVALID_FCM_ERROR_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token"
]);

let cachedFirebaseAdmin = null;
let cachedFirebaseInitPromise = null;

function resolveServiceAccountPath(rawPath) {
  const trimmed = typeof rawPath === "string" ? rawPath.trim() : "";
  if (!trimmed) return "";
  return path.isAbsolute(trimmed) ? trimmed : path.resolve(__dirname, trimmed);
}

export function isFirebaseAdminConfigured() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawJson.length > 0) {
    return true;
  }
  const saPath = resolveServiceAccountPath(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
  if (saPath && fs.existsSync(saPath)) {
    return true;
  }
  return false;
}

function loadServiceAccountCredential() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawJson.length > 0) {
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw Object.assign(
        new Error("Format FIREBASE_SERVICE_ACCOUNT_JSON tidak valid."),
        { statusCode: 503 }
      );
    }
    if (!parsed || typeof parsed !== "object" || !parsed.private_key || !parsed.client_email) {
      throw Object.assign(
        new Error("FIREBASE_SERVICE_ACCOUNT_JSON tidak memuat field Service Account yang lengkap."),
        { statusCode: 503 }
      );
    }
    return parsed;
  }

  const saPath = resolveServiceAccountPath(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
  if (saPath && fs.existsSync(saPath)) {
    let parsed;
    try {
      const fileContent = fs.readFileSync(saPath, "utf8");
      parsed = JSON.parse(fileContent);
    } catch {
      throw Object.assign(
        new Error("Gagal membaca atau mem-parsing file FIREBASE_SERVICE_ACCOUNT_PATH."),
        { statusCode: 503 }
      );
    }
    if (!parsed || typeof parsed !== "object" || !parsed.private_key || !parsed.client_email) {
      throw Object.assign(
        new Error("File FIREBASE_SERVICE_ACCOUNT_PATH tidak memuat field Service Account yang lengkap."),
        { statusCode: 503 }
      );
    }
    return parsed;
  }

  throw Object.assign(
    new Error("Firebase Admin Service Account belum dikonfigurasi pada server."),
    { statusCode: 503 }
  );
}

async function getFirebaseAdmin() {
  if (cachedFirebaseAdmin) {
    return cachedFirebaseAdmin;
  }
  if (!cachedFirebaseInitPromise) {
    cachedFirebaseInitPromise = (async () => {
      const mod = await import("firebase-admin");
      const fb = mod?.default || mod;
      if (!fb || typeof fb.initializeApp !== "function") {
        throw Object.assign(new Error("Modul firebase-admin gagal dimuat."), { statusCode: 500 });
      }
      if (!Array.isArray(fb.apps) || fb.apps.length === 0) {
        const serviceAccount = loadServiceAccountCredential();
        fb.initializeApp({
          credential: fb.credential.cert(serviceAccount)
        });
      }
      cachedFirebaseAdmin = fb;
      return fb;
    })().catch((err) => {
      cachedFirebaseInitPromise = null;
      throw err;
    });
  }
  return cachedFirebaseInitPromise;
}

function sanitizeText(raw, maxLength) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function sanitizeFirestoreDocId(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_META_ID_LENGTH) return "";
  if (trimmed === "." || trimmed === ".." || trimmed.includes("/") || trimmed.includes("\\")) {
    return "";
  }
  return trimmed;
}

function sanitizeRecipientUids(rawList, senderUid) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    const cleanUid = sanitizeFirestoreDocId(item);
    if (!cleanUid || cleanUid === senderUid || seen.has(cleanUid)) {
      continue;
    }
    seen.add(cleanUid);
    result.push(cleanUid);
    if (result.length >= MAX_RECIPIENTS) {
      break;
    }
  }
  return result;
}

export function registerSmessagingPushRoutes(app) {
  app.post("/api/push/notify", async (req, res) => {
    try {
      const authHeader = req.get("authorization") || "";
      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
          ok: false,
          error: "Header Authorization: Bearer <idToken> wajib disertakan."
        });
      }

      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "Firebase ID Token tidak boleh kosong."
        });
      }

      let fb;
      try {
        fb = await getFirebaseAdmin();
      } catch (initError) {
        const statusCode = Number.isInteger(initError?.statusCode) ? initError.statusCode : 503;
        return res.status(statusCode).json({
          ok: false,
          error: initError?.message || "Layanan Firebase Admin belum siap."
        });
      }

      let decodedToken;
      try {
        decodedToken = await fb.auth().verifyIdToken(idToken);
      } catch {
        return res.status(401).json({
          ok: false,
          error: "Firebase ID Token tidak valid atau telah kedaluwarsa."
        });
      }

      const senderUid = sanitizeFirestoreDocId(decodedToken?.uid);
      if (!senderUid) {
        return res.status(401).json({
          ok: false,
          error: "UID pengirim pada token autentikasi tidak valid."
        });
      }

      const bodyPayload = req.body && typeof req.body === "object" ? req.body : {};
      const rawKind = bodyPayload.kind;
      const kind = rawKind === "call" ? "call" : rawKind === "message" || rawKind === undefined ? "message" : null;
      if (!kind) {
        return res.status(400).json({
          ok: false,
          error: "Field 'kind' harus bernilai 'call' atau 'message'."
        });
      }

      const recipientUids = sanitizeRecipientUids(bodyPayload.recipientUids, senderUid);
      if (recipientUids.length === 0) {
        return res.status(200).json({ ok: true, sent: 0, failed: 0 });
      }

      const isCall = kind === "call";
      const cleanTitle =
        sanitizeText(bodyPayload.title, MAX_TITLE_LENGTH) ||
        (isCall ? "Panggilan Masuk SMessaging" : "Pesan Baru SMessaging");
      const cleanBody =
        sanitizeText(bodyPayload.body, MAX_BODY_LENGTH) ||
        (isCall ? "Ketuk untuk menjawab panggilan" : "Anda menerima pesan baru");
      const cleanThreadId = sanitizeText(bodyPayload.threadId, MAX_META_ID_LENGTH);
      const cleanCallId = sanitizeText(bodyPayload.callId, MAX_META_ID_LENGTH);
      const cleanCallType = bodyPayload.callType === "video" ? "video" : "audio";

      const db = fb.firestore();
      const snapshots = await Promise.all(
        recipientUids.map((uid) => db.collection("users").doc(uid).collection("pushTokens").get())
      );

      const tokenToDocRefs = new Map();
      for (const snap of snapshots) {
        if (!snap || !Array.isArray(snap.docs)) continue;
        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          const token = typeof data?.token === "string" ? data.token.trim() : "";
          if (token.length < MIN_FCM_TOKEN_LENGTH) continue;
          const refs = tokenToDocRefs.get(token) || [];
          refs.push(docSnap.ref);
          tokenToDocRefs.set(token, refs);
        }
      }

      const uniqueTokens = Array.from(tokenToDocRefs.keys());
      if (uniqueTokens.length === 0) {
        return res.status(200).json({ ok: true, sent: 0, failed: 0 });
      }

      const androidNotification = {
        channelId: isCall ? "sk_calls_v2" : "sk_messages_v2",
        sound: "default",
        defaultVibrateTimings: true,
        visibility: "public"
      };
      if (isCall) {
        androidNotification.tag = `call_${cleanCallId || senderUid}`;
      }

      const androidConfig = {
        priority: "high",
        ttl: isCall ? 30 * 1000 : 24 * 60 * 60 * 1000,
        notification: androidNotification
      };

      const dataPayload = {
        kind,
        senderUid,
        title: cleanTitle,
        body: cleanBody,
        threadId: cleanThreadId,
        callId: cleanCallId,
        callType: isCall ? cleanCallType : ""
      };

      let sent = 0;
      let failed = 0;
      const deletePromises = [];
      const messaging = fb.messaging();

      for (let i = 0; i < uniqueTokens.length; i += MAX_MULTICAST_BATCH) {
        const tokenBatch = uniqueTokens.slice(i, i + MAX_MULTICAST_BATCH);
        const multicastMessage = {
          tokens: tokenBatch,
          notification: {
            title: cleanTitle,
            body: cleanBody
          },
          data: dataPayload,
          android: androidConfig
        };

        const batchResult = await messaging.sendEachForMulticast(multicastMessage);
        sent += Number(batchResult?.successCount || 0);
        failed += Number(batchResult?.failureCount || 0);

        if (Array.isArray(batchResult?.responses)) {
          batchResult.responses.forEach((resp, idx) => {
            if (!resp?.success && INVALID_FCM_ERROR_CODES.has(resp?.error?.code)) {
              const badToken = tokenBatch[idx];
              const refs = tokenToDocRefs.get(badToken) || [];
              for (const docRef of refs) {
                deletePromises.push(docRef.delete().catch(() => {}));
              }
            }
          });
        }
      }

      if (deletePromises.length > 0) {
        await Promise.allSettled(deletePromises);
      }

      return res.status(200).json({ ok: true, sent, failed });
    } catch (error) {
      console.error("[SMessaging Push Error]", {
        code: error?.code || "PUSH_NOTIFY_ERROR",
        message: typeof error?.message === "string" ? error.message : "Gagal mengirim push notification."
      });
      return res.status(500).json({
        ok: false,
        error: "Gagal memproses pengiriman push notification."
      });
    }
  });
}

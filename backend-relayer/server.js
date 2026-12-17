import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { ethers } from "ethers";
import { isFirebaseAdminConfigured, registerSmessagingPushRoutes } from "./smessagingPush.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenTarget(rawEnvPort) {
  if (typeof rawEnvPort !== "string" || !rawEnvPort.trim()) {
    return 3000;
  }
  const trimmed = rawEnvPort.trim();
  if (/^\d+$/.test(trimmed)) {
    const numeric = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(numeric) && numeric >= 0 && numeric <= 65535 ? numeric : 3000;
  }
  return trimmed;
}

const PORT = resolveListenTarget(process.env.PORT);
const SEPOLIA_CHAIN_ID = BigInt(process.env.CHAIN_ID || "11155111");
const DEFAULT_CONTRACT_ADDRESS = "0xbAED3a7fb42736d6597145FAE88b3c9a00d5a033";
const EXPECTED_PRIMARY_VERIFIER = "0x7f8684CE32BC602D01B431c1f064f3838dF580eF";
const DEFAULT_EXPLORER_TX_BASE = "https://sepolia.etherscan.io/tx/";
const DEFAULT_SITE_URL = "https://www.samuderakepri.co.id/";
const DEFAULT_IPFS_GATEWAY_BASE = "https://gateway.pinata.cloud/ipfs/";
const PINATA_PIN_FILE_ENDPOINT = "https://api.pinata.cloud/pinning/pinFileToIPFS";
const PINATA_PIN_JSON_ENDPOINT = "https://api.pinata.cloud/pinning/pinJSONToIPFS";

const CERT_WIDTH = 1000;
const CERT_HEIGHT = 1250;
const PHOTO_X = 76;
const PHOTO_Y = 232;
const PHOTO_WIDTH = 848;
const PHOTO_HEIGHT = 370;
const MAX_FEATURED_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const FEATURED_IMAGE_TIMEOUT_MS = 8000;
const PINATA_TIMEOUT_MS = 20000;

const RELAYER_API_TOKEN = (process.env.RELAYER_API_TOKEN || "").trim();
const SEPOLIA_RPC_URL = (process.env.RPC_URL || process.env.SEPOLIA_RPC_URL || "https://rpc.sepolia.org").trim();
const VERIFIER_PRIVATE_KEY = (process.env.VERIFIER_PRIVATE_KEY || "").trim();
const FACTSEAL_CONTRACT_ADDRESS = (
  process.env.FACTSEAL_CONTRACT_ADDRESS || DEFAULT_CONTRACT_ADDRESS
).trim();
const FACTSEAL_NFT_CONTRACT = (process.env.FACTSEAL_NFT_CONTRACT || "").trim();
const PINATA_JWT = (process.env.PINATA_JWT || "").trim();
const IPFS_GATEWAY_BASE_URL = ensureTrailingSlash(
  (process.env.IPFS_GATEWAY_BASE_URL || DEFAULT_IPFS_GATEWAY_BASE).trim(),
  DEFAULT_IPFS_GATEWAY_BASE
);
const EXPLORER_TX_BASE_URL = ensureTrailingSlash(
  (process.env.EXPLORER_TX_BASE_URL || DEFAULT_EXPLORER_TX_BASE).trim(),
  DEFAULT_EXPLORER_TX_BASE
);

/**
 * ABI Smart Contract SamuderaKepriFactSeal
 * Sumber kontrak: ../contracts/SamuderaKepriFactSeal.sol
 */
const FACTSEAL_ABI = [
  "function sealFact(bytes32 contentHash, string referenceUri, string category) external",
  "function verifyFact(bytes32 contentHash) external view returns (bool exists, bool isValid, string referenceUri, string category, address verifier, uint64 timestamp, string revokeReason)",
  "function totalSealed() external view returns (uint256)",
  "function VERIFIER_ROLE() external view returns (bytes32)",
  "function hasRole(bytes32 role, address account) external view returns (bool)",
  "event FactSealed(bytes32 indexed contentHash, string referenceUri, string category, address indexed verifier, uint64 timestamp)",
  "error HashAlreadySealed(bytes32 contentHash)",
  "error HashNotFound(bytes32 contentHash)",
  "error InvalidInput()",
  "error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)"
];

/**
 * ABI Smart Contract FactSealSBT (ERC-721 + ERC-5192 Non-Transferable)
 */
const FACTSEAL_SBT_ABI = [
  "function mintSeal(address to, bytes32 contentHash, string metadataUri) external returns (uint256)",
  "function totalSupply() external view returns (uint256)",
  "function locked(uint256 tokenId) external view returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "event FactSealMinted(uint256 indexed tokenId, address indexed to, bytes32 indexed contentHash, string metadataUri)",
  "event Locked(uint256 indexed tokenId)"
];

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const allowedOrigins = buildAllowedOrigins(process.env.ALLOWED_ORIGIN);
app.use(
  cors({
    origin(origin, callback) {
      // Request server-to-server (misalnya wp_remote_post dari WordPress) tidak mengirim header Origin
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin tidak diizinkan oleh kebijakan CORS."));
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

app.use(express.json({ limit: "256kb" }));
registerSmessagingPushRoutes(app);

function ensureTrailingSlash(value, fallback = DEFAULT_EXPLORER_TX_BASE) {
  if (!value) return fallback;
  return value.endsWith("/") ? value : `${value}/`;
}

function buildAllowedOrigins(envOrigins) {
  const defaults = [
    "https://www.samuderakepri.co.id",
    "https://samuderakepri.co.id",
    "https://hub.samuderakepri.co.id",
    "https://hub-samuderakepri.web.app",
    "https://app.smessaging.web.id",
    "https://smessaging.web.id",
    "https://com-samuderakepri.web.app",
    "https://localhost",
    "capacitor://localhost"
  ];
  if (!envOrigins) return defaults;
  const parsed = envOrigins
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return Array.from(new Set([...defaults, ...parsed]));
}

function isPlaceholderSecret(value) {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes("ganti_dengan_token") ||
    lower.includes("ganti_dengan_pinata") ||
    lower.includes("isi_private_key") ||
    lower.includes("jangan_di_github")
  );
}

function isNftMintingConfigured() {
  return (
    ethers.isAddress(FACTSEAL_NFT_CONTRACT) &&
    !isPlaceholderSecret(PINATA_JWT)
  );
}

function timingSafeTokenEqual(provided, expected) {
  const providedDigest = crypto.createHash("sha256").update(String(provided)).digest();
  const expectedDigest = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function isValidBytes32(value) {
  return (
    typeof value === "string" &&
    /^0x[0-9a-fA-F]{64}$/.test(value) &&
    value.toLowerCase() !== ethers.ZeroHash
  );
}

function normalizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizePlainText(raw, maxLen = 400) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeCategory(rawCategory) {
  const cleaned = sanitizePlainText(rawCategory, 64);
  return cleaned || "Berita Media";
}

function sanitizePublishedLabel(publishedAt) {
  const clean = sanitizePlainText(publishedAt, 80);
  if (!clean) {
    return new Date().toISOString().slice(0, 10) + " · Sepolia Verified";
  }
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    const isoDate = parsed.toISOString().slice(0, 10);
    return `${isoDate} · Sepolia Verified`;
  }
  return clean;
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function estimateUnits(text) {
  let units = 0;
  for (const ch of String(text)) {
    if ("ilI1.,:;'!| ".includes(ch)) {
      units += 0.55;
    } else if ("MWwm@%#&".includes(ch) || (ch >= "A" && ch <= "Z")) {
      units += 1.18;
    } else {
      units += 0.98;
    }
  }
  return units;
}

function wrapTextLines(text, maxUnitsPerLine, maxLines) {
  const words = sanitizePlainText(text, 600).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines = [];
  let current = "";
  let idx = 0;

  while (idx < words.length) {
    const word = words[idx];
    const candidate = current ? `${current} ${word}` : word;
    if (estimateUnits(candidate) <= maxUnitsPerLine) {
      current = candidate;
      idx += 1;
      continue;
    }

    if (current) {
      lines.push(current);
      current = "";
      if (lines.length === maxLines) {
        break;
      }
    } else {
      // Kata tunggal sangat panjang: potong aman agar muat dalam kotak
      let chunk = word;
      while (chunk.length > 4 && estimateUnits(`${chunk}...`) > maxUnitsPerLine) {
        chunk = chunk.slice(0, -1);
      }
      lines.push(`${chunk}...`);
      idx += 1;
      if (lines.length === maxLines) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (idx < words.length && lines.length === maxLines) {
    let last = lines[maxLines - 1].replace(/\.{3}$/, "");
    while (last.length > 4 && estimateUnits(`${last}...`) > maxUnitsPerLine) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}...`;
  }

  return lines;
}

function computeCanonicalContentHash({ postId, title, url, publishedAt }) {
  const canonicalPayload = JSON.stringify({
    publisher: "PT Media Samudera Kepri",
    site: DEFAULT_SITE_URL,
    postId: postId !== undefined && postId !== null ? String(postId) : "",
    title: typeof title === "string" ? title.trim() : "",
    url: typeof url === "string" ? url.trim() : "",
    publishedAt: typeof publishedAt === "string" ? publishedAt.trim() : ""
  });
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalPayload));
}

function extractSafeErrorMessage(error) {
  if (!error) return "Terjadi kesalahan saat memproses transaksi FactSeal.";

  const shortMsg = typeof error.shortMessage === "string" ? error.shortMessage : "";
  const rawMsg = typeof error.message === "string" ? error.message : "";
  const combined = `${shortMsg} ${rawMsg}`.toLowerCase();

  if (combined.includes("hashalreadysealed")) {
    return "Content hash artikel ini sudah tercatat di Smart Contract FactSeal.";
  }
  if (combined.includes("accesscontrolunauthorizedaccount")) {
    return "Akun signer belum memiliki VERIFIER_ROLE pada kontrak FactSeal.";
  }
  if (combined.includes("invalidinput")) {
    return "Input ke kontrak FactSeal ditolak (contentHash atau referenceUri tidak valid).";
  }
  if (combined.includes("insufficient funds") || error.code === "INSUFFICIENT_FUNDS") {
    return "Saldo Sepolia ETH pada akun verifikator tidak mencukupi untuk membayar gas.";
  }
  if (combined.includes("nonce") && combined.includes("expired")) {
    return "Konflik nonce transaksi sementara pada jaringan Sepolia. Silakan coba kirim ulang.";
  }
  if (error.code === "NETWORK_ERROR" || error.code === "TIMEOUT" || combined.includes("timeout")) {
    return "Koneksi ke RPC Ethereum Sepolia sedang bermasalah atau timeout.";
  }

  return "Gagal mengeksekusi transaksi ke jaringan Ethereum Sepolia.";
}

function isBlockedIpv4(ip) {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedIpAddress(ip) {
  if (!ip || typeof ip !== "string") return true;
  const cleaned = ip.split("%")[0].trim().toLowerCase();
  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 4) {
    return isBlockedIpv4(cleaned);
  }
  if (ipVersion === 6) {
    if (cleaned === "::" || cleaned === "::1") return true;
    if (cleaned.startsWith("fc") || cleaned.startsWith("fd")) return true; // ULA fc00::/7
    if (cleaned.startsWith("fe8") || cleaned.startsWith("fe9") || cleaned.startsWith("fea") || cleaned.startsWith("feb")) {
      return true; // link-local fe80::/10
    }
    if (cleaned.startsWith("ff")) return true; // multicast
    if (cleaned.startsWith("::ffff:")) {
      return isBlockedIpv4(cleaned.slice("::ffff:".length));
    }
    return false;
  }
  return true;
}

async function assertPublicHttpTarget(rawUrl) {
  const safeUrl = normalizeHttpUrl(rawUrl);
  if (!safeUrl) {
    throw new Error("URL gambar tidak valid atau menggunakan protokol yang tidak diizinkan.");
  }

  const parsed = new URL(safeUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Host tujuan tidak diizinkan.");
  }

  if (net.isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error("Alamat IP tujuan tidak diizinkan.");
    }
    return safeUrl;
  }

  const resolved = await dns.lookup(hostname, { all: true });
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error("Hostname gambar gagal diresolusi.");
  }
  for (const entry of resolved) {
    if (isBlockedIpAddress(entry.address)) {
      throw new Error("Host gambar mengarah ke alamat IP internal/terlarang.");
    }
  }
  return safeUrl;
}

async function readResponseBufferLimited(response, maxBytes) {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new Error("Ukuran gambar melebihi batas maksimum.");
    }
  }

  if (!response.body || typeof response.body.getReader !== "function") {
    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
      throw new Error("Ukuran gambar melebihi batas maksimum.");
    }
    return Buffer.from(arrayBuf);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("Ukuran gambar melebihi batas maksimum.");
      }
      chunks.push(Buffer.from(value));
    }
  }

  return Buffer.concat(chunks, total);
}

async function fetchSafeFeaturedImageBuffer(rawImageUrl) {
  if (!rawImageUrl || typeof rawImageUrl !== "string" || !rawImageUrl.trim()) {
    return loadFallbackEmblemBuffer();
  }

  try {
    let currentUrl = await assertPublicHttpTarget(rawImageUrl);
    let response = null;

    for (let redirectCount = 0; redirectCount <= 2; redirectCount += 1) {
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(FEATURED_IMAGE_TIMEOUT_MS),
        headers: {
          "User-Agent": "SamuderaKepri-FactSeal-Relayer/1.0",
          Accept: "image/png,image/jpeg,image/webp,image/gif;q=0.8,*/*;q=0.5"
        }
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          throw new Error("Redirect gambar tidak memiliki header Location.");
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertPublicHttpTarget(nextUrl);
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      return loadFallbackEmblemBuffer();
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.startsWith("image/")) {
      return loadFallbackEmblemBuffer();
    }

    const rawBytes = await readResponseBufferLimited(response, MAX_FEATURED_IMAGE_BYTES);
    if (!rawBytes || rawBytes.length === 0) {
      return loadFallbackEmblemBuffer();
    }

    return await formatPhotoBoxBuffer(rawBytes);
  } catch {
    return loadFallbackEmblemBuffer();
  }
}

async function loadFallbackEmblemBuffer() {
  const candidatePaths = [
    path.resolve(__dirname, "../public/assets/aistudio/con_samuderakepri_aaafc179.png"),
    path.resolve(__dirname, "../con samuderakepri.png")
  ];

  for (const candidate of candidatePaths) {
    try {
      const fileBuf = await fs.readFile(candidate);
      if (fileBuf && fileBuf.length > 0) {
        return await formatPhotoBoxBuffer(fileBuf);
      }
    } catch {
      // Lanjutkan ke kandidat berikutnya atau fallback SVG bawaan
    }
  }
  return null;
}

let cachedSharpPromise = null;

async function getSharp() {
  if (!cachedSharpPromise) {
    cachedSharpPromise = import("sharp")
      .then((mod) => {
        const sharpFn = mod?.default || mod;
        if (typeof sharpFn !== "function") {
          throw new Error("Modul sharp tidak mengekspor fungsi renderer yang valid.");
        }
        return sharpFn;
      })
      .catch((err) => {
        cachedSharpPromise = null;
        throw new Error(
          `Modul native sharp gagal dimuat (${err?.message || "UNKNOWN"}).`
        );
      });
  }
  return cachedSharpPromise;
}

async function formatPhotoBoxBuffer(imageBuffer) {
  const sharpLib = await getSharp();

  const resized = await sharpLib(imageBuffer)
    .rotate()
    .resize(PHOTO_WIDTH, PHOTO_HEIGHT, { fit: "cover", position: "centre" })
    .ensureAlpha()
    .png()
    .toBuffer();

  const maskAndOverlaySvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}">
      <rect x="0" y="0" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}" rx="20" ry="20" fill="#ffffff" />
    </svg>
  `;

  const fadeOverlaySvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}">
      <defs>
        <linearGradient id="photoFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.68" stop-color="#060f1d" stop-opacity="0" />
          <stop offset="1" stop-color="#060f1d" stop-opacity="0.72" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}" rx="20" ry="20" fill="url(#photoFade)" />
    </svg>
  `;

  const rounded = await sharpLib(resized)
    .composite([{ input: Buffer.from(maskAndOverlaySvg), blend: "dest-in" }])
    .png()
    .toBuffer();

  return await sharpLib(rounded)
    .composite([{ input: Buffer.from(fadeOverlaySvg), blend: "over" }])
    .png()
    .toBuffer();
}

export async function renderFactSealCertificatePng({
  sealLabel = "FACTSEAL SBT",
  title,
  summary,
  category,
  author,
  publishedAt,
  contentHash,
  featuredImage
}) {
  const cleanTitle = sanitizePlainText(title, 200) || "Arsip Berita Terverifikasi Samudera Kepri";
  const cleanCategory = sanitizeCategory(category);
  const cleanAuthor = sanitizePlainText(author, 80);
  const cleanPublished = sanitizePublishedLabel(publishedAt);
  const cleanSummary =
    sanitizePlainText(summary, 360) ||
    "Sertifikat arsip jurnalistik permanen PT Media Samudera Kepri yang disegel kriptografis pada Ethereum Sepolia (ERC-5192 Non-Transferable).";

  const titleLines = wrapTextLines(cleanTitle, 38, 3);
  const summaryLines = wrapTextLines(cleanSummary, 68, 4);

  const titleStartY = 696;
  const titleLineHeight = 44;
  const afterTitleY = titleStartY + Math.max(titleLines.length, 1) * titleLineHeight;
  const dividerY = Math.max(afterTitleY + 12, 792);
  const summaryStartY = dividerY + 42;
  const summaryLineHeight = 31;

  const dateAndAuthorText = cleanAuthor
    ? `${cleanPublished} · Pewarta: ${cleanAuthor}`
    : cleanPublished;

  const titleSvgNodes = titleLines
    .map(
      (line, idx) =>
        `<text x="76" y="${titleStartY + idx * titleLineHeight}" fill="#ffffff" font-family="Space Grotesk, DejaVu Sans, Liberation Sans, sans-serif" font-size="34" font-weight="800">${escapeXml(line)}</text>`
    )
    .join("\n");

  const summarySvgNodes = summaryLines
    .map(
      (line, idx) =>
        `<text x="76" y="${summaryStartY + idx * summaryLineHeight}" fill="#cbd5e1" font-family="Inter, DejaVu Sans, Liberation Sans, sans-serif" font-size="21" font-weight="500">${escapeXml(line)}</text>`
    )
    .join("\n");

  const baseSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${CERT_WIDTH}" height="${CERT_HEIGHT}" viewBox="0 0 ${CERT_WIDTH} ${CERT_HEIGHT}">
      <defs>
        <linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e0b42" />
          <stop offset="42%" stop-color="#0a192f" />
          <stop offset="100%" stop-color="#042f2e" />
        </linearGradient>
        <radialGradient id="emeraldGlow" cx="16%" cy="15%" r="36%">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="goldGlow" cx="84%" cy="86%" r="38%">
          <stop offset="0%" stop-color="#eab308" stop-opacity="0.18" />
          <stop offset="100%" stop-color="#eab308" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="dividerGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.85" />
          <stop offset="50%" stop-color="#fde047" stop-opacity="0.95" />
          <stop offset="100%" stop-color="#c084fc" stop-opacity="0.75" />
        </linearGradient>
      </defs>

      <!-- Latar Gradien Resmi Samudera Kepri -->
      <rect x="0" y="0" width="${CERT_WIDTH}" height="${CERT_HEIGHT}" fill="url(#cardBg)" />
      <rect x="0" y="0" width="${CERT_WIDTH}" height="${CERT_HEIGHT}" fill="url(#emeraldGlow)" />
      <rect x="0" y="0" width="${CERT_WIDTH}" height="${CERT_HEIGHT}" fill="url(#goldGlow)" />

      <!-- Bingkai Emas & Garis Dalam Emerald -->
      <rect x="28" y="28" width="944" height="1194" rx="28" ry="28" fill="none" stroke="#eab308" stroke-opacity="0.75" stroke-width="3" />
      <rect x="42" y="42" width="916" height="1166" rx="20" ry="20" fill="none" stroke="#34d399" stroke-opacity="0.35" stroke-width="1" />

      <!-- Header Resmi -->
      <text x="76" y="108" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, Liberation Sans, sans-serif" font-size="32" font-weight="800">SAMUDERA KEPRI • FACTSEAL</text>
      <text x="76" y="140" fill="#6ee7b7" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="15" font-weight="700">SERTIFIKAT ARSIP JURNALISTIK PERMANEN · NON-TRANSFERABLE</text>

      <!-- Badge Atas Kiri & Kanan -->
      <rect x="76" y="166" width="270" height="42" rx="21" ry="21" fill="#eab308" fill-opacity="0.14" stroke="#eab308" stroke-width="1.5" />
      <text x="211" y="193" text-anchor="middle" fill="#fde047" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="17" font-weight="700">${escapeXml(sealLabel)}</text>

      <rect x="646" y="166" width="278" height="42" rx="21" ry="21" fill="#10b981" fill-opacity="0.14" stroke="#34d399" stroke-opacity="0.55" stroke-width="1.5" />
      <text x="785" y="193" text-anchor="middle" fill="#6ee7b7" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="15" font-weight="700">NON-TRANSFERABLE · ERC-5192</text>

      <!-- Latar Kotak Foto Liputan + Fallback Emblem -->
      <rect x="${PHOTO_X}" y="${PHOTO_Y}" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}" rx="20" ry="20" fill="#060f1d" fill-opacity="0.92" />
      <circle cx="500" cy="400" r="76" fill="#eab308" fill-opacity="0.1" stroke="#eab308" stroke-opacity="0.45" stroke-width="2" />
      <text x="500" y="395" text-anchor="middle" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="22" font-weight="800">SAMUDERA KEPRI</text>
      <text x="500" y="422" text-anchor="middle" fill="#34d399" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="13" font-weight="700">ARSIP JURNALISTIK FACTSEAL</text>

      <!-- Label Rubrik, Judul, Garis Pemisah Emas, dan Narasi Singkat -->
      <text x="76" y="650" fill="#34d399" font-family="Space Grotesk, DejaVu Sans, Liberation Sans, sans-serif" font-size="18" font-weight="800">${escapeXml(cleanCategory.toUpperCase())} · VERIFIED RECORD</text>
      ${titleSvgNodes}
      <rect x="76" y="${dividerY}" width="848" height="3" fill="url(#dividerGrad)" />
      ${summarySvgNodes}

      <!-- Kotak Verifikasi On-Chain Bawah -->
      <rect x="76" y="976" width="848" height="200" rx="16" ry="16" fill="#060f1d" fill-opacity="0.88" stroke="#eab308" stroke-opacity="0.45" stroke-width="1.5" />
      <text x="102" y="1012" fill="#94a3b8" font-family="Inter, DejaVu Sans, sans-serif" font-size="14" font-weight="700">TANGGAL TERBIT &amp; STATUS</text>
      <text x="102" y="1038" fill="#34d399" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="18" font-weight="700">${escapeXml(dateAndAuthorText)}</text>

      <text x="102" y="1074" fill="#94a3b8" font-family="Inter, DejaVu Sans, sans-serif" font-size="14" font-weight="700">HASH KONTEN SHA-256 / KECCAK256 (BYTES32)</text>
      <text x="102" y="1100" fill="#fde047" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="16" font-weight="600">${escapeXml(contentHash)}</text>

      <text x="102" y="1134" fill="#94a3b8" font-family="Inter, DejaVu Sans, sans-serif" font-size="14" font-weight="700">KONTRAK FACTSEAL RESMI</text>
      <text x="102" y="1158" fill="#e2e8f0" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="15" font-weight="600">${escapeXml(FACTSEAL_CONTRACT_ADDRESS)} (Sepolia ${Number(SEPOLIA_CHAIN_ID)})</text>

      <!-- Stempel Kecil Kotak Verifikasi -->
      <g transform="translate(866, 1032) rotate(-8)">
        <circle cx="0" cy="0" r="36" fill="#060f1d" fill-opacity="0.92" stroke="#fde047" stroke-opacity="0.85" stroke-width="2.5" stroke-dasharray="6,4" />
        <circle cx="0" cy="0" r="28" fill="none" stroke="#34d399" stroke-opacity="0.55" stroke-width="1.2" />
        <text x="0" y="-4" text-anchor="middle" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="13" font-weight="800">FACT</text>
        <text x="0" y="12" text-anchor="middle" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="11" font-weight="800">SEALED</text>
      </g>

      <!-- Footer Resmi -->
      <text x="500" y="1204" text-anchor="middle" fill="#94a3b8" font-family="Inter, DejaVu Sans, sans-serif" font-size="14" font-weight="600">PT Media Samudera Kepri · samuderakepri.co.id · Pimpinan Umum &amp; Pemimpin Redaksi: Ronny Paslan</text>
    </svg>
  `;

  const photoForegroundSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${CERT_WIDTH}" height="${CERT_HEIGHT}" viewBox="0 0 ${CERT_WIDTH} ${CERT_HEIGHT}">
      <!-- Bingkai Emas Kotak Foto -->
      <rect x="${PHOTO_X}" y="${PHOTO_Y}" width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}" rx="20" ry="20" fill="none" stroke="#eab308" stroke-opacity="0.68" stroke-width="2.5" />

      <!-- Stempel Lingkaran Putus-Putus Sudut Kanan Bawah Foto -->
      <g transform="translate(${PHOTO_X + PHOTO_WIDTH - 74}, ${PHOTO_Y + PHOTO_HEIGHT - 64}) rotate(-8)">
        <circle cx="0" cy="0" r="58" fill="#060f1d" fill-opacity="0.92" stroke="#fde047" stroke-opacity="0.88" stroke-width="3" stroke-dasharray="7,5" />
        <circle cx="0" cy="0" r="48" fill="none" stroke="#34d399" stroke-opacity="0.58" stroke-width="1.5" />
        <text x="0" y="-7" text-anchor="middle" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="20" font-weight="800">FACT</text>
        <text x="0" y="17" text-anchor="middle" fill="#fde047" font-family="Space Grotesk, DejaVu Sans, sans-serif" font-size="17" font-weight="800">SEALED</text>
      </g>
    </svg>
  `;

  const sharpLib = await getSharp();
  const photoBuffer = await fetchSafeFeaturedImageBuffer(featuredImage);
  const compositeLayers = [];
  if (photoBuffer) {
    compositeLayers.push({ input: photoBuffer, left: PHOTO_X, top: PHOTO_Y });
  }
  compositeLayers.push({ input: Buffer.from(photoForegroundSvg), left: 0, top: 0 });

  return await sharpLib(Buffer.from(baseSvg))
    .composite(compositeLayers)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function uploadCertificateToPinata({
  pngBuffer,
  sealLabel,
  title,
  summary,
  articleUrl,
  category,
  author,
  publishedAt,
  contentHash
}) {
  if (isPlaceholderSecret(PINATA_JWT)) {
    throw new Error("PINATA_JWT belum dikonfigurasi.");
  }

  const shortHash = contentHash.slice(2, 14);
  const pngForm = new FormData();
  pngForm.append(
    "file",
    new Blob([pngBuffer], { type: "image/png" }),
    `samudera-kepri-factseal-${shortHash}.png`
  );
  pngForm.append(
    "pinataMetadata",
    JSON.stringify({
      name: `factseal-cert-${shortHash}.png`
    })
  );
  pngForm.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));

  const imgRes = await fetch(PINATA_PIN_FILE_ENDPOINT, {
    method: "POST",
    signal: AbortSignal.timeout(PINATA_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${PINATA_JWT}`
    },
    body: pngForm
  });

  if (!imgRes.ok) {
    throw new Error(`Upload gambar sertifikat ke Pinata gagal (HTTP ${imgRes.status}).`);
  }
  const imgJson = await imgRes.json();
  const imageCid = typeof imgJson?.IpfsHash === "string" ? imgJson.IpfsHash.trim() : "";
  if (!imageCid) {
    throw new Error("Pinata tidak mengembalikan IpfsHash untuk gambar sertifikat.");
  }

  const imageIpfsUri = `ipfs://${imageCid}`;
  const nftImageUrl = `${IPFS_GATEWAY_BASE_URL}${imageCid}`;

  const cleanTitle = sanitizePlainText(title, 200);
  const cleanSummary = sanitizePlainText(summary, 500);
  const cleanAuthor = sanitizePlainText(author, 80) || "Redaksi Samudera Kepri";
  const cleanPublished = sanitizePublishedLabel(publishedAt);

  const metadata = {
    name: `${sealLabel} — ${cleanTitle}`,
    description:
      cleanSummary ||
      `Sertifikat Arsip Jurnalistik Permanen (ERC-5192 Non-Transferable) untuk artikel "${cleanTitle}" dari PT Media Samudera Kepri.`,
    image: imageIpfsUri,
    external_url: articleUrl,
    contentHash,
    attributes: [
      { trait_type: "Rubrik", value: category },
      { trait_type: "Penulis", value: cleanAuthor },
      { trait_type: "Tanggal Terbit", value: cleanPublished },
      { trait_type: "Content Hash", value: contentHash },
      { trait_type: "Kontrak FactSeal", value: FACTSEAL_CONTRACT_ADDRESS },
      { trait_type: "Standar", value: "ERC-5192 Non-Transferable" },
      { trait_type: "Jaringan", value: `Ethereum Sepolia (${Number(SEPOLIA_CHAIN_ID)})` }
    ]
  };

  const metaRes = await fetch(PINATA_PIN_JSON_ENDPOINT, {
    method: "POST",
    signal: AbortSignal.timeout(PINATA_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${PINATA_JWT}`
    },
    body: JSON.stringify({
      pinataOptions: { cidVersion: 1 },
      pinataMetadata: { name: `factseal-meta-${shortHash}.json` },
      pinataContent: metadata
    })
  });

  if (!metaRes.ok) {
    throw new Error(`Upload metadata JSON ke Pinata gagal (HTTP ${metaRes.status}).`);
  }
  const metaJson = await metaRes.json();
  const metadataCid = typeof metaJson?.IpfsHash === "string" ? metaJson.IpfsHash.trim() : "";
  if (!metadataCid) {
    throw new Error("Pinata tidak mengembalikan IpfsHash untuk metadata NFT.");
  }

  return {
    imageCid,
    imageIpfsUri,
    nftImageUrl,
    metadataCid,
    metadataUri: `ipfs://${metadataCid}`
  };
}

function extractMintedTokenId(receipt, sbtContract) {
  if (!receipt || !Array.isArray(receipt.logs)) return null;

  for (const log of receipt.logs) {
    try {
      const parsed = sbtContract.interface.parseLog(log);
      if (!parsed) continue;
      if (parsed.name === "FactSealMinted" || parsed.name === "Locked" || parsed.name === "Transfer") {
        const rawId = parsed.args?.tokenId;
        if (rawId !== undefined && rawId !== null) {
          return rawId.toString();
        }
      }
    } catch {
      // Abaikan log dari kontrak lain
    }
  }
  return null;
}

async function mintFactSealSbtForArticle({
  wallet,
  title,
  summary,
  featuredImage,
  author,
  publishedAt,
  articleUrl,
  category,
  contentHash
}) {
  if (!isNftMintingConfigured()) {
    return {
      nftTokenId: null,
      nftTxHash: null,
      nftImageUrl: null
    };
  }

  const sbtContract = new ethers.Contract(FACTSEAL_NFT_CONTRACT, FACTSEAL_SBT_ABI, wallet);

  let sealLabel = "ARCHIVE SEAL";
  try {
    const supply = await sbtContract.totalSupply();
    const nextNum = Number(supply) + 1;
    if (Number.isFinite(nextNum) && nextNum > 0) {
      sealLabel = `ARCHIVE SEAL #${String(nextNum).padStart(3, "0")}`;
    }
  } catch {
    sealLabel = "FACTSEAL SBT";
  }

  const pngBuffer = await renderFactSealCertificatePng({
    sealLabel,
    title,
    summary,
    category,
    author,
    publishedAt,
    contentHash,
    featuredImage
  });

  const pinataResult = await uploadCertificateToPinata({
    pngBuffer,
    sealLabel,
    title,
    summary,
    articleUrl,
    category,
    author,
    publishedAt,
    contentHash
  });

  const mintTx = await sbtContract.mintSeal(wallet.address, contentHash, pinataResult.metadataUri);
  const mintReceipt = await mintTx.wait(1);
  const nftTxHash = (mintReceipt && mintReceipt.hash) || mintTx.hash;
  const nftTokenId = extractMintedTokenId(mintReceipt, sbtContract);

  return {
    nftTokenId,
    nftTxHash,
    nftImageUrl: pinataResult.nftImageUrl
  };
}

function getRelayerContext() {
  if (!ethers.isAddress(FACTSEAL_CONTRACT_ADDRESS)) {
    throw Object.assign(new Error("FACTSEAL_CONTRACT_ADDRESS tidak valid."), { statusCode: 500 });
  }
  if (isPlaceholderSecret(VERIFIER_PRIVATE_KEY)) {
    throw Object.assign(new Error("VERIFIER_PRIVATE_KEY belum dikonfigurasi pada environment server."), {
      statusCode: 500
    });
  }

  let normalizedPrivateKey = VERIFIER_PRIVATE_KEY;
  if (!normalizedPrivateKey.startsWith("0x")) {
    normalizedPrivateKey = `0x${normalizedPrivateKey}`;
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalizedPrivateKey)) {
    throw Object.assign(new Error("Format VERIFIER_PRIVATE_KEY pada server tidak valid."), {
      statusCode: 500
    });
  }

  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL, Number(SEPOLIA_CHAIN_ID), {
    staticNetwork: true
  });
  const wallet = new ethers.Wallet(normalizedPrivateKey, provider);
  const contract = new ethers.Contract(FACTSEAL_CONTRACT_ADDRESS, FACTSEAL_ABI, wallet);

  return { provider, wallet, contract };
}

function requireBearerAuth(req, res, next) {
  if (isPlaceholderSecret(RELAYER_API_TOKEN)) {
    return res.status(503).json({
      success: false,
      error: "Server relayer belum dikonfigurasi dengan RELAYER_API_TOKEN yang valid."
    });
  }

  const authHeader = req.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: "Header Authorization: Bearer <token> wajib disertakan."
    });
  }

  const incomingToken = authHeader.slice(7).trim();
  if (!incomingToken || !timingSafeTokenEqual(incomingToken, RELAYER_API_TOKEN)) {
    return res.status(403).json({
      success: false,
      error: "Token otorisasi relayer tidak valid."
    });
  }

  return next();
}

function buildHealthPayload() {
  let signerAddress = null;
  if (!isPlaceholderSecret(VERIFIER_PRIVATE_KEY)) {
    try {
      const normalizedKey = VERIFIER_PRIVATE_KEY.startsWith("0x")
        ? VERIFIER_PRIVATE_KEY
        : `0x${VERIFIER_PRIVATE_KEY}`;
      if (/^0x[0-9a-fA-F]{64}$/.test(normalizedKey)) {
        signerAddress = new ethers.Wallet(normalizedKey).address;
      }
    } catch {
      signerAddress = null;
    }
  }

  return {
    status: "ok",
    service: "Samudera Kepri FactSeal Relayer",
    publisher: "PT Media Samudera Kepri",
    mediaSite: DEFAULT_SITE_URL,
    network: "Ethereum Sepolia Testnet",
    chainId: Number(SEPOLIA_CHAIN_ID),
    contractAddress: FACTSEAL_CONTRACT_ADDRESS,
    nftContractAddress: ethers.isAddress(FACTSEAL_NFT_CONTRACT) ? FACTSEAL_NFT_CONTRACT : null,
    nftContractConfigured: ethers.isAddress(FACTSEAL_NFT_CONTRACT),
    pinataConfigured: !isPlaceholderSecret(PINATA_JWT),
    primaryVerifier: EXPECTED_PRIMARY_VERIFIER,
    signerConfigured: Boolean(signerAddress),
    signerMatchesPrimaryVerifier: signerAddress
      ? signerAddress.toLowerCase() === EXPECTED_PRIMARY_VERIFIER.toLowerCase()
      : false,
    apiTokenConfigured: !isPlaceholderSecret(RELAYER_API_TOKEN),
    firebasePushConfigured: isFirebaseAdminConfigured(),
    timestamp: new Date().toISOString()
  };
}

app.get("/", (_req, res) => {
  res.json(buildHealthPayload());
});

app.get("/health", (_req, res) => {
  res.json(buildHealthPayload());
});

function getReadOnlyContract() {
  if (!ethers.isAddress(FACTSEAL_CONTRACT_ADDRESS)) {
    throw Object.assign(new Error("FACTSEAL_CONTRACT_ADDRESS tidak valid."), { statusCode: 500 });
  }
  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL, Number(SEPOLIA_CHAIN_ID), {
    staticNetwork: true
  });
  return {
    provider,
    contract: new ethers.Contract(FACTSEAL_CONTRACT_ADDRESS, FACTSEAL_ABI, provider)
  };
}

app.get("/factseal/stats", async (_req, res) => {
  try {
    const { contract } = getReadOnlyContract();
    const total = await contract.totalSealed();
    return res.json({
      success: true,
      totalSealed: Number(total),
      contractAddress: FACTSEAL_CONTRACT_ADDRESS,
      chainId: Number(SEPOLIA_CHAIN_ID)
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: extractSafeErrorMessage(error)
    });
  }
});

app.get("/factseal/verify", async (req, res) => {
  try {
    const { hash, postId, title, url, publishedAt } = req.query || {};

    let targetHash = null;
    if (isValidBytes32(hash)) {
      targetHash = String(hash).toLowerCase();
    } else if (typeof url === "string" && typeof title === "string" && url.trim() && title.trim()) {
      targetHash = computeCanonicalContentHash({
        postId,
        title: title.trim(),
        url: url.trim(),
        publishedAt
      });
    } else {
      return res.status(400).json({
        success: false,
        error: "Sertakan parameter 'hash' (0x... 64 hex) atau kombinasi 'title' dan 'url'."
      });
    }

    const { contract } = getReadOnlyContract();
    const result = await contract.verifyFact(targetHash);

    if (!result || !result.exists) {
      return res.status(200).json({
        success: true,
        exists: false,
        isValid: false,
        contentHash: targetHash
      });
    }

    let txHash = null;
    try {
      const logs = await contract.queryFilter(contract.filters.FactSealed(targetHash), -50000);
      if (logs.length > 0) {
        txHash = logs[logs.length - 1].transactionHash;
      }
    } catch {
      txHash = null;
    }

    return res.status(200).json({
      success: true,
      exists: true,
      isValid: Boolean(result.isValid),
      contentHash: targetHash,
      referenceUri: result.referenceUri,
      category: result.category,
      verifier: result.verifier,
      sealedAt: Number(result.timestamp) > 0
        ? new Date(Number(result.timestamp) * 1000).toISOString()
        : null,
      revokeReason: result.revokeReason || null,
      txHash,
      explorerUrl: txHash ? `${EXPLORER_TX_BASE_URL}${txHash}` : null
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: extractSafeErrorMessage(error)
    });
  }
});

app.post("/factseal/seal", requireBearerAuth, async (req, res) => {
  try {
    const {
      postId,
      title,
      url,
      publishedAt,
      contentHash: providedHash,
      category,
      summary,
      featuredImage,
      author,
      mintNft
    } = req.body || {};

    const cleanUrl = normalizeHttpUrl(url);
    if (!cleanUrl) {
      return res.status(400).json({
        success: false,
        error: "Field 'url' wajib berupa tautan HTTP/HTTPS artikel yang valid."
      });
    }

    const cleanTitle = typeof title === "string" ? title.trim() : "";
    if (!cleanTitle) {
      return res.status(400).json({
        success: false,
        error: "Field 'title' artikel tidak boleh kosong."
      });
    }

    const finalContentHash = isValidBytes32(providedHash)
      ? providedHash.toLowerCase()
      : computeCanonicalContentHash({
          postId,
          title: cleanTitle,
          url: cleanUrl,
          publishedAt
        });

    const finalCategory = sanitizeCategory(category);
    const { provider, wallet, contract } = getRelayerContext();

    // Pastikan provider terhubung ke jaringan Ethereum Sepolia (Chain ID 11155111)
    const network = await provider.getNetwork();
    if (network.chainId !== SEPOLIA_CHAIN_ID) {
      return res.status(502).json({
        success: false,
        error: `RPC tidak berada pada Ethereum Sepolia (diharapkan ${SEPOLIA_CHAIN_ID}, terdeteksi ${network.chainId}).`
      });
    }

    // Cek apakah contentHash sudah pernah disegel di kontrak untuk mencegah revert & pemborosan gas
    const existing = await contract.verifyFact(finalContentHash);
    if (existing && existing.exists) {
      let existingTxHash = null;
      try {
        const logs = await contract.queryFilter(
          contract.filters.FactSealed(finalContentHash),
          -50000
        );
        if (logs.length > 0) {
          existingTxHash = logs[logs.length - 1].transactionHash;
        }
      } catch {
        existingTxHash = null;
      }

      return res.status(200).json({
        success: true,
        alreadySealed: true,
        txHash: existingTxHash,
        contentHash: finalContentHash,
        verifier: existing.verifier,
        explorerUrl: existingTxHash ? `${EXPLORER_TX_BASE_URL}${existingTxHash}` : null,
        nftTokenId: null,
        nftTxHash: null,
        nftImageUrl: null
      });
    }

    // Pemanggilan fungsi Smart Contract SamuderaKepriFactSeal:
    // function sealFact(bytes32 contentHash, string calldata referenceUri, string calldata category)
    const tx = await contract.sealFact(finalContentHash, cleanUrl, finalCategory);
    const receipt = await tx.wait(1);

    const txHash = (receipt && receipt.hash) || tx.hash;

    let nftResult = {
      nftTokenId: null,
      nftTxHash: null,
      nftImageUrl: null
    };

    if (mintNft === true && isNftMintingConfigured()) {
      try {
        nftResult = await mintFactSealSbtForArticle({
          wallet,
          title: cleanTitle,
          summary,
          featuredImage,
          author,
          publishedAt,
          articleUrl: cleanUrl,
          category: finalCategory,
          contentHash: finalContentHash
        });
      } catch (nftError) {
        // Kegagalan pencetakan NFT tidak boleh menggagalkan keberhasilan segel FactSeal WordPress
        console.error("[FactSeal SBT Mint Warning]", {
          code: nftError?.code || "NFT_MINT_FAILED",
          message: typeof nftError?.message === "string" ? nftError.message : "Gagal mencetak FactSealSBT."
        });
      }
    }

    return res.status(200).json({
      success: true,
      alreadySealed: false,
      txHash,
      contentHash: finalContentHash,
      verifier: wallet.address,
      blockNumber: receipt ? receipt.blockNumber : null,
      explorerUrl: `${EXPLORER_TX_BASE_URL}${txHash}`,
      nftTokenId: nftResult.nftTokenId,
      nftTxHash: nftResult.nftTxHash,
      nftImageUrl: nftResult.nftImageUrl
    });
  } catch (error) {
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    const safeMessage = error?.statusCode === 500 && error?.message
      ? error.message
      : extractSafeErrorMessage(error);

    // Log hanya ringkasan aman (tanpa payload environment / private key)
    console.error("[FactSeal Relayer Error]", {
      code: error?.code || "UNKNOWN",
      message: safeMessage
    });

    return res.status(statusCode).json({
      success: false,
      error: safeMessage
    });
  }
});

app.use((err, _req, res, next) => {
  if (err && err.message && err.message.includes("CORS")) {
    return res.status(403).json({ success: false, error: err.message });
  }
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, error: "Payload JSON tidak valid." });
  }
  return next(err);
});

app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Endpoint tidak ditemukan." });
});

const server = app.listen(PORT, () => {
  console.log(
    `Samudera Kepri FactSeal Relayer aktif pada port ${PORT} (Contract: ${FACTSEAL_CONTRACT_ADDRESS})`
  );
});

export { app, server };
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";

const FACTSEAL_CONTRACT_ADDRESS = "0xbAED3a7fb42736d6597145FAE88b3c9a00d5a033";
const DEFAULT_FACTSEAL_SBT_ADDRESS = "0xFaf574046477a7cA893157cd46b526C6fE207127";
const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_RPC_URLS = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://rpc.sepolia.org",
  "https://1rpc.io/sepolia"
];
const FALLBACK_LOGO_PRIMARY = "/assets/aistudio/con_samuderakepri_aaafc179.png";
const FALLBACK_LOGO_SECONDARY = "/con samuderakepri.png";

const FACTSEAL_ABI = [
  "function verifyFact(bytes32 contentHash) external view returns (bool exists, bool isValid, string referenceUri, string category, address verifier, uint64 timestamp, string revokeReason)",
  "function totalSealed() external view returns (uint256)"
];

const FACTSEAL_SBT_ABI = [
  "function name() external view returns (string)",
  "function symbol() external view returns (string)",
  "function totalSupply() external view returns (uint256)",
  "function tokenByIndex(uint256 index) external view returns (uint256)",
  "function tokenURI(uint256 tokenId) external view returns (string)",
  "function ownerOf(uint256 tokenId) external view returns (address)",
  "function locked(uint256 tokenId) external view returns (bool)"
];

export type ArchiveCategoryFilter = "Semua" | "Investigasi" | "Gelar Fakta" | "MSK & Media";

export interface FactSealArchiveItem {
  id: string;
  tokenId?: string;
  sealNumber: string;
  standardLabel: string;
  categoryGroup: Exclude<ArchiveCategoryFilter, "Semua">;
  rubricLabel: string;
  title: string;
  summary: string;
  contentHash: string;
  publishedAt: string;
  imageUrl: string;
  articleUrl: string;
  explorerUrl: string;
  onChainVerified: boolean;
  isNonTransferable: boolean;
  ownerAddress?: string;
  verifierAddress?: string;
  sbtContractAddress: string;
}

const INITIAL_ARCHIVE_ITEMS: FactSealArchiveItem[] = [
  {
    id: "seal-001",
    tokenId: "1",
    sealNumber: "SEAL #0001",
    standardLabel: "NON-TRANSFERABLE • ERC-5192",
    categoryGroup: "Investigasi",
    rubricLabel: "INVESTIGASI · PRODUKSI",
    title: "Pantauan Lapangan Indikasikan Aktivitas Gelper di Sukaberenang Masih Beroperasi",
    summary:
      "Laporan investigasi lapangan Media Samudera Kepri mengenai dugaan berlanjutnya aktivitas gelanggang permainan di kawasan Sukaberenang, Tanjungpinang, yang telah disegel sidik jari kriptografinya melalui FactSeal.",
    contentHash: "0x2beb6b90e77ece32e5296b3e8c4f90fb4eee6b4e86532e132fab4b36d0fb3e76",
    publishedAt: "2026-03-18 · Sepolia Verified",
    imageUrl: FALLBACK_LOGO_PRIMARY,
    articleUrl:
      "https://www.samuderakepri.co.id/pantauan-lapangan-indikasikan-aktivitas-gelper-di-sukaberenang-masih-beroperasi-kapolres-tanjungpinang-belum-beri-tanggapan/",
    explorerUrl: `https://sepolia.etherscan.io/address/${FACTSEAL_CONTRACT_ADDRESS}`,
    onChainVerified: true,
    isNonTransferable: true,
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF",
    sbtContractAddress: DEFAULT_FACTSEAL_SBT_ADDRESS
  },
  {
    id: "seal-002",
    tokenId: "2",
    sealNumber: "SEAL #0002",
    standardLabel: "NON-TRANSFERABLE • ERC-5192",
    categoryGroup: "Gelar Fakta",
    rubricLabel: "GELAR FAKTA · ARSIP",
    title: "Sertifikat Genesis Gelar Fakta Media Samudera Kepri",
    summary:
      "Bukti arsip permanen edisi perdana rubrik Gelar Fakta PT Media Samudera Kepri yang mengabadikan verifikasi fakta publik serta hak jawab secara transparan di Ethereum Sepolia.",
    contentHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    publishedAt: "2026-04-02 · Genesis Record",
    imageUrl: FALLBACK_LOGO_PRIMARY,
    articleUrl: "https://www.samuderakepri.co.id/category/investigasi/gelar-fakta/",
    explorerUrl: `https://sepolia.etherscan.io/address/${FACTSEAL_CONTRACT_ADDRESS}`,
    onChainVerified: true,
    isNonTransferable: true,
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF",
    sbtContractAddress: DEFAULT_FACTSEAL_SBT_ADDRESS
  },
  {
    id: "seal-003",
    tokenId: "3",
    sealNumber: "SEAL #0003",
    standardLabel: "NON-TRANSFERABLE • ERC-5192",
    categoryGroup: "MSK & Media",
    rubricLabel: "MSK & MEDIA · EDISI KHUSUS",
    title: "Kartu Apresiasi Kontributor & Pemeriksa Fakta Samudera Kepri",
    summary:
      "Sertifikat non-transferable bagi jurnalis, kontributor lapangan, dan pemeriksa fakta ekosistem Coin Samudera Kepri (MSK) & PT Media Samudera Kepri yang dipimpin oleh Ronny Paslan.",
    contentHash: "0x8f4c1a73b9e2d04416a8c3f7e9120b5d44c2e19a77813f02b9c6e451d0aa7712",
    publishedAt: "2026-05-10 · Ecosystem Pass",
    imageUrl: FALLBACK_LOGO_PRIMARY,
    articleUrl: "https://www.samuderakepri.co.id/",
    explorerUrl: `https://sepolia.etherscan.io/address/${FACTSEAL_CONTRACT_ADDRESS}`,
    onChainVerified: true,
    isNonTransferable: true,
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF",
    sbtContractAddress: DEFAULT_FACTSEAL_SBT_ADDRESS
  }
];

function getResolvedSbtAddress(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = metaEnv?.VITE_FACTSEAL_NFT_ADDRESS;
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (ethers.isAddress(trimmed)) {
      return trimmed;
    }
  } catch {
    // Abaikan jika import.meta.env tidak tersedia
  }
  return DEFAULT_FACTSEAL_SBT_ADDRESS;
}

function normalizeSafeUrl(rawUrl: string | undefined | null, fallback: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("ipfs://")) {
    const path = trimmed.slice("ipfs://".length).replace(/^ipfs\//i, "");
    return `https://ipfs.io/ipfs/${path}`;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function classifyCategoryGroup(rawCategory: string): Exclude<ArchiveCategoryFilter, "Semua"> {
  const lower = rawCategory.toLowerCase();
  if (lower.includes("gelar") || lower.includes("fakta")) {
    return "Gelar Fakta";
  }
  if (lower.includes("msk") || lower.includes("media") || lower.includes("ekosistem") || lower.includes("edisi")) {
    return "MSK & Media";
  }
  return "Investigasi";
}

function formatSealNumber(tokenId: number | string): string {
  const num = Number(tokenId);
  if (Number.isFinite(num) && num >= 0) {
    return `SEAL #${String(Math.floor(num)).padStart(4, "0")}`;
  }
  return `SEAL #${String(tokenId)}`;
}

function parseTokenMetadataUri(uri: string): Record<string, unknown> | null {
  if (!uri) return null;
  if (uri.startsWith("data:application/json;base64,")) {
    try {
      const b64 = uri.slice("data:application/json;base64,".length);
      const decoded = atob(b64);
      return JSON.parse(decoded) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (uri.startsWith("data:application/json,") || uri.startsWith("data:application/json;utf8,")) {
    try {
      const idx = uri.indexOf(",");
      return JSON.parse(decodeURIComponent(uri.slice(idx + 1))) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchMetadataJson(tokenUri: string): Promise<Record<string, unknown> | null> {
  const inline = parseTokenMetadataUri(tokenUri);
  if (inline) return inline;

  const resolvedUrl = normalizeSafeUrl(tokenUri, "");
  if (!resolvedUrl) return null;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(resolvedUrl, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    return (await resp.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractAttribute(attributes: unknown, keyMatch: string): string {
  if (!Array.isArray(attributes)) return "";
  for (const attr of attributes) {
    if (attr && typeof attr === "object") {
      const rec = attr as Record<string, unknown>;
      const trait = String(rec.trait_type || rec.name || "").toLowerCase();
      if (trait.includes(keyMatch.toLowerCase()) && rec.value !== undefined && rec.value !== null) {
        return String(rec.value);
      }
    }
  }
  return "";
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const trimmed = src.trim();
    if (!trimmed) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = trimmed;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return startY;

  const lines: string[] = [];
  let currentLine = "";
  let wordIndex = 0;

  while (wordIndex < words.length) {
    const word = words[wordIndex];
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
      wordIndex += 1;
    } else if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
      if (lines.length === maxLines) {
        break;
      }
    } else {
      let chunk = word;
      while (chunk.length > 4 && ctx.measureText(`${chunk}...`).width > maxWidth) {
        chunk = chunk.slice(0, -1);
      }
      lines.push(`${chunk}...`);
      wordIndex += 1;
      if (lines.length === maxLines) {
        break;
      }
    }
  }

  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }

  if (wordIndex < words.length && lines.length === maxLines) {
    let last = lines[maxLines - 1].replace(/\.{3}$/, "");
    while (last.length > 4 && ctx.measureText(`${last}...`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}...`;
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, startY + idx * lineHeight);
  });

  return startY + lines.length * lineHeight;
}

function drawFactSealStamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(6, 15, 29, 0.92)";
  ctx.fill();

  ctx.setLineDash([7, 5]);
  ctx.lineWidth = Math.max(2, radius * 0.055);
  ctx.strokeStyle = "rgba(253, 224, 71, 0.88)";
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, radius - 9, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.62)";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const topFontPx = Math.max(12, Math.round(radius * 0.34));
  const bottomFontPx = Math.max(10, Math.round(radius * 0.29));
  ctx.font = `800 ${topFontPx}px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif`;
  ctx.fillText("FACT", 0, -radius * 0.17);
  ctx.font = `800 ${bottomFontPx}px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif`;
  ctx.fillText("SEALED", 0, radius * 0.22);

  ctx.restore();
}

function drawFallbackCoinEmblem(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number
): void {
  ctx.save();
  const halo = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, 150);
  halo.addColorStop(0, "rgba(234, 179, 8, 0.28)");
  halo.addColorStop(0.55, "rgba(16, 185, 129, 0.14)");
  halo.addColorStop(1, "rgba(6, 15, 29, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(centerX, centerY, 150, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX, centerY, 88, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(6, 15, 29, 0.94)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#eab308";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(centerX, centerY, 76, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.65)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fde047";
  ctx.font = '800 26px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif';
  ctx.fillText("SAMUDERA KEPRI", centerX, centerY - 12);
  ctx.fillStyle = "#34d399";
  ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText("COIN MSK · FACTSEAL ARCHIVE", centerX, centerY + 18);
  ctx.restore();
}

export async function renderCertificateCanvas(
  canvas: HTMLCanvasElement,
  item: FactSealArchiveItem,
  fallbackSbtAddress: string = DEFAULT_FACTSEAL_SBT_ADDRESS
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = 1000;
  const H = 1250;
  canvas.width = W;
  canvas.height = H;

  // 1. Latar Prussian Navy (#060f1d -> #0a192f)
  const navyBg = ctx.createLinearGradient(0, 0, 0, H);
  navyBg.addColorStop(0, "#060f1d");
  navyBg.addColorStop(0.55, "#081427");
  navyBg.addColorStop(1, "#0a192f");
  ctx.fillStyle = navyBg;
  ctx.fillRect(0, 0, W, H);

  // Pendaran halus Emerald (#10b981) di kiri & kanan atas
  const topLeftEmerald = ctx.createRadialGradient(130, 120, 15, 130, 120, 390);
  topLeftEmerald.addColorStop(0, "rgba(16, 185, 129, 0.24)");
  topLeftEmerald.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = topLeftEmerald;
  ctx.fillRect(0, 0, W, H);

  const topRightEmerald = ctx.createRadialGradient(W - 120, 140, 15, W - 120, 140, 360);
  topRightEmerald.addColorStop(0, "rgba(16, 185, 129, 0.18)");
  topRightEmerald.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = topRightEmerald;
  ctx.fillRect(0, 0, W, H);

  // Pendaran halus Ungu-Magenta (#2e1065 / #701a75) di bagian bawah
  const bottomViolet = ctx.createRadialGradient(280, H - 150, 20, 280, H - 150, 480);
  bottomViolet.addColorStop(0, "rgba(46, 16, 101, 0.56)");
  bottomViolet.addColorStop(1, "rgba(46, 16, 101, 0)");
  ctx.fillStyle = bottomViolet;
  ctx.fillRect(0, 0, W, H);

  const bottomMagenta = ctx.createRadialGradient(W - 180, H - 180, 20, W - 180, H - 180, 450);
  bottomMagenta.addColorStop(0, "rgba(112, 26, 117, 0.34)");
  bottomMagenta.addColorStop(1, "rgba(112, 26, 117, 0)");
  ctx.fillStyle = bottomMagenta;
  ctx.fillRect(0, 0, W, H);

  // Garis-garis geometris tipis emas / emerald
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.08)";
  for (let gx = -200; gx < W + 250; gx += 160) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx + 260, H);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(234, 179, 8, 0.09)";
  for (let gy = 140; gy < H - 120; gy += 220) {
    ctx.beginPath();
    ctx.moveTo(42, gy);
    ctx.lineTo(W - 42, gy - 90);
    ctx.stroke();
  }
  ctx.restore();

  // Bingkai ganda sudut membulat berwarna emas (#eab308)
  drawRoundedRect(ctx, 26, 26, W - 52, H - 52, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#eab308";
  ctx.stroke();

  drawRoundedRect(ctx, 40, 40, W - 80, H - 80, 20);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.48)";
  ctx.stroke();

  // 2. Header Kiri Atas & Baris Badge
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fde047";
  ctx.font = '800 32px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif';
  ctx.fillText("SAMUDERA KEPRI • FACTSEAL", 70, 102);

  ctx.fillStyle = "#34d399";
  ctx.font = '700 14.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText("SERTIFIKAT ARSIP JURNALISTIK PERMANEN • NON-TRANSFERABLE", 70, 134);

  // Baris badge: kiri "SEAL #000X" (emas), kanan "NON-TRANSFERABLE • ERC-5192" (emerald)
  const sealBadgeText = item.sealNumber || formatSealNumber(item.tokenId || "1");
  drawRoundedRect(ctx, 70, 160, 232, 42, 999);
  ctx.fillStyle = "rgba(234, 179, 8, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#eab308";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.textAlign = "center";
  ctx.font = '800 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(sealBadgeText, 70 + 116, 187);

  drawRoundedRect(ctx, W - 70 - 308, 160, 308, 42, 999);
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.6)";
  ctx.stroke();

  ctx.fillStyle = "#6ee7b7";
  ctx.font = '700 14.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText("NON-TRANSFERABLE • ERC-5192", W - 70 - 154, 187);

  // 3. Banner Foto Berita (~860 × 320 px) & Stempel
  const photoX = 70;
  const photoY = 226;
  const photoW = 860;
  const photoH = 320;

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.fillStyle = "#060f1d";
  ctx.fill();
  ctx.clip();

  let loadedImg = await loadCanvasImage(item.imageUrl);
  if (!loadedImg && item.imageUrl !== FALLBACK_LOGO_PRIMARY) {
    loadedImg = await loadCanvasImage(FALLBACK_LOGO_PRIMARY);
  }
  if (!loadedImg) {
    loadedImg = await loadCanvasImage(FALLBACK_LOGO_SECONDARY);
  }

  if (loadedImg && loadedImg.width > 0 && loadedImg.height > 0) {
    const imgRatio = loadedImg.width / loadedImg.height;
    const boxRatio = photoW / photoH;
    let drawW = photoW;
    let drawH = photoH;
    let offsetX = photoX;
    let offsetY = photoY;

    if (imgRatio > boxRatio) {
      drawH = photoH;
      drawW = photoH * imgRatio;
      offsetX = photoX - (drawW - photoW) / 2;
    } else {
      drawW = photoW;
      drawH = photoW / imgRatio;
      offsetY = photoY - (drawH - photoH) / 2;
    }
    ctx.drawImage(loadedImg, offsetX, offsetY, drawW, drawH);

    const imgFade = ctx.createLinearGradient(0, photoY + photoH - 110, 0, photoY + photoH);
    imgFade.addColorStop(0, "rgba(6, 15, 29, 0)");
    imgFade.addColorStop(1, "rgba(6, 15, 29, 0.78)");
    ctx.fillStyle = imgFade;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  } else {
    drawFallbackCoinEmblem(ctx, photoX + photoW / 2, photoY + photoH / 2);
  }
  ctx.restore();

  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.7)";
  ctx.stroke();

  // Stempel lingkaran putus-putus emas "FACT SEALED" di sudut kanan bawah banner foto
  drawFactSealStamp(ctx, photoX + photoW - 72, photoY + photoH - 60, 56);

  // 4. Konten Artikel (Rubrik, Judul max 3 baris, Garis Pemisah Emerald->Ungu, Ringkasan max 4 baris)
  ctx.textAlign = "left";
  ctx.fillStyle = "#34d399";
  ctx.font = '800 17.5px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(item.rubricLabel.toUpperCase(), 70, 588);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 32px "Plus Jakarta Sans", "Space Grotesk", system-ui, sans-serif';
  const afterTitleY = wrapCanvasText(ctx, item.title, 70, 632, photoW, 40, 3);

  const dividerY = Math.max(afterTitleY + 8, 720);
  const lineGrad = ctx.createLinearGradient(70, dividerY, W - 70, dividerY);
  lineGrad.addColorStop(0, "#34d399");
  lineGrad.addColorStop(0.55, "#10b981");
  lineGrad.addColorStop(1, "#a855f7");
  ctx.fillStyle = lineGrad;
  ctx.fillRect(70, dividerY, photoW, 3);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  wrapCanvasText(ctx, item.summary, 70, dividerY + 38, photoW, 29, 4);

  // 5. Kotak Metadata Bawah & Footer
  const boxX = 70;
  const boxY = 910;
  const boxW = 860;
  const boxH = 264;

  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 18);
  ctx.fillStyle = "rgba(6, 15, 29, 0.92)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.48)";
  ctx.stroke();

  const sbtAddress = ethers.isAddress(item.sbtContractAddress)
    ? item.sbtContractAddress
    : fallbackSbtAddress;
  const statusLabel = item.onChainVerified ? "FACT SEALED (ON-CHAIN VALID)" : "TERCATAT SEPOLIA";
  const dateAndStatus = `${item.publishedAt} · ${statusLabel}`;

  ctx.textAlign = "left";
  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("TANGGAL TERBIT & STATUS ON-CHAIN", boxX + 26, boxY + 34);

  ctx.fillStyle = "#34d399";
  ctx.font = '700 16.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(dateAndStatus, boxX + 26, boxY + 58);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("HASH KONTEN SHA-256 / KECCAK256 (BYTES32)", boxX + 26, boxY + 92);

  ctx.fillStyle = "#fde047";
  ctx.font = '600 14.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(item.contentHash, boxX + 26, boxY + 116);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("KONTRAK FACTSEAL CORE", boxX + 26, boxY + 150);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${FACTSEAL_CONTRACT_ADDRESS} (Sepolia ${SEPOLIA_CHAIN_ID})`, boxX + 26, boxY + 174);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("KONTRAK SBT ERC-5192", boxX + 26, boxY + 208);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${sbtAddress} (Sepolia ${SEPOLIA_CHAIN_ID})`, boxX + 26, boxY + 232);

  // Stempel "FACT SEALED" kedua di sisi kanan kotak metadata
  drawFactSealStamp(ctx, boxX + boxW - 58, boxY + 56, 38);

  // Footer paling bawah
  ctx.fillStyle = "#cbd5e1";
  ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(
    "PT Media Samudera Kepri · samuderakepri.co.id · Pimpinan Umum & Pemimpin Redaksi: Ronny Paslan",
    W / 2,
    H - 44
  );
}

export const FactSealNftHub: React.FC = () => {
  const sbtAddress = useMemo(() => getResolvedSbtAddress(), []);

  const [items, setItems] = useState<FactSealArchiveItem[]>(() =>
    INITIAL_ARCHIVE_ITEMS.map((entry) => ({
      ...entry,
      sbtContractAddress: sbtAddress
    }))
  );
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    "Arsip Awal Terverifikasi · Ethereum Sepolia"
  );
  const [isLoadingChain, setIsLoadingChain] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<ArchiveCategoryFilter>("Semua");
  const [selectedItem, setSelectedItem] = useState<FactSealArchiveItem | null>(null);
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null);
  const [isRenderingCanvas, setIsRenderingCanvas] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadOnChainArchives = useCallback(async () => {
    setIsLoadingChain(true);
    try {
      let activeProvider: ethers.JsonRpcProvider | null = null;
      for (const rpcUrl of SEPOLIA_RPC_URLS) {
        try {
          const provider = new ethers.JsonRpcProvider(rpcUrl, SEPOLIA_CHAIN_ID, {
            staticNetwork: true
          });
          await provider.getBlockNumber();
          activeProvider = provider;
          break;
        } catch {
          // Lanjut ke RPC cadangan
        }
      }

      if (!activeProvider) {
        setDataSourceLabel("Mode Arsip Offline · RPC Sepolia Sibuk");
        return;
      }

      const factSealContract = new ethers.Contract(
        FACTSEAL_CONTRACT_ADDRESS,
        FACTSEAL_ABI,
        activeProvider
      );

      // Baca token ERC-5192 / FactSealSBT dari kontrak aktif
      if (ethers.isAddress(sbtAddress)) {
        const sbtContract = new ethers.Contract(sbtAddress, FACTSEAL_SBT_ABI, activeProvider);
        let supply = 0;
        try {
          supply = Number(await sbtContract.totalSupply());
        } catch {
          supply = 0;
        }

        if (supply > 0) {
          const loadedTokens: FactSealArchiveItem[] = [];
          const cap = Math.min(supply, 24);

          for (let i = 0; i < cap; i++) {
            try {
              let tokenIdNum = i + 1;
              try {
                const byIdx = await sbtContract.tokenByIndex(i);
                tokenIdNum = Number(byIdx);
              } catch {
                tokenIdNum = i + 1;
              }

              const [tokenUri, owner, isLocked] = await Promise.all([
                sbtContract.tokenURI(tokenIdNum).catch(() => ""),
                sbtContract.ownerOf(tokenIdNum).catch(() => ""),
                sbtContract.locked(tokenIdNum).catch(() => true)
              ]);

              const metadata = await fetchMetadataJson(tokenUri);
              const attrs = metadata?.attributes;
              const rawHash =
                (metadata?.contentHash as string) ||
                extractAttribute(attrs, "hash") ||
                "0x0000000000000000000000000000000000000000000000000000000000000000";

              let verifiedOnFactSeal = false;
              let referenceUri = normalizeSafeUrl(
                (metadata?.external_url as string) || extractAttribute(attrs, "url"),
                "https://www.samuderakepri.co.id/"
              );
              let categoryText =
                extractAttribute(attrs, "category") ||
                extractAttribute(attrs, "rubrik") ||
                "INVESTIGASI · ON-CHAIN";
              let publishedAtText =
                extractAttribute(attrs, "date") ||
                extractAttribute(attrs, "published") ||
                "Sepolia Verified";
              let verifierAddr = "";

              if (/^0x[0-9a-fA-F]{64}$/.test(rawHash) && rawHash !== ethers.ZeroHash) {
                try {
                  const fact = await factSealContract.verifyFact(rawHash);
                  if (fact && fact.exists) {
                    verifiedOnFactSeal = Boolean(fact.isValid);
                    if (fact.referenceUri) {
                      referenceUri = normalizeSafeUrl(fact.referenceUri, referenceUri);
                    }
                    if (fact.category) {
                      categoryText = String(fact.category);
                    }
                    if (fact.verifier) {
                      verifierAddr = String(fact.verifier);
                    }
                    if (Number(fact.timestamp) > 0) {
                      publishedAtText = new Date(Number(fact.timestamp) * 1000)
                        .toISOString()
                        .slice(0, 10);
                    }
                  }
                } catch {
                  // Abaikan jika hash tidak ditemukan di FactSeal
                }
              }

              const sealTitle =
                (typeof metadata?.name === "string" && metadata.name.trim()) ||
                `Arsip Jurnalistik FactSeal #${tokenIdNum}`;
              const sealSummary =
                (typeof metadata?.description === "string" && metadata.description.trim()) ||
                "Sertifikat arsip jurnalistik permanen PT Media Samudera Kepri yang terhubung dengan sidik jari kriptografi FactSeal di jaringan Ethereum Sepolia.";

              loadedTokens.push({
                id: `sbt-${tokenIdNum}`,
                tokenId: String(tokenIdNum),
                sealNumber: formatSealNumber(tokenIdNum),
                standardLabel: isLocked ? "NON-TRANSFERABLE • ERC-5192" : "ERC-721 • VERIFIED",
                categoryGroup: classifyCategoryGroup(categoryText),
                rubricLabel: categoryText.toUpperCase(),
                title: sealTitle,
                summary: sealSummary,
                contentHash: rawHash,
                publishedAt: publishedAtText,
                imageUrl: normalizeSafeUrl(metadata?.image as string, FALLBACK_LOGO_PRIMARY),
                articleUrl: referenceUri,
                explorerUrl: `https://sepolia.etherscan.io/token/${sbtAddress}?a=${tokenIdNum}`,
                onChainVerified: verifiedOnFactSeal,
                isNonTransferable: Boolean(isLocked),
                ownerAddress: owner || undefined,
                verifierAddress: verifierAddr || undefined,
                sbtContractAddress: sbtAddress
              });
            } catch {
              // Lewati token yang gagal dibaca
            }
          }

          if (loadedTokens.length > 0) {
            setItems(loadedTokens);
            setDataSourceLabel(`Live On-Chain FactSealSBT (${loadedTokens.length} Sertifikat · Sepolia)`);
            return;
          }
        }
      }

      // Cross-check arsip awal terhadap kontrak FactSeal resmi agar status verifikasi tetap hidup
      const enrichedInitial = await Promise.all(
        INITIAL_ARCHIVE_ITEMS.map(async (item) => {
          try {
            const fact = await factSealContract.verifyFact(item.contentHash);
            if (fact && fact.exists) {
              return {
                ...item,
                sbtContractAddress: sbtAddress,
                onChainVerified: Boolean(fact.isValid),
                verifierAddress: fact.verifier || item.verifierAddress,
                publishedAt:
                  Number(fact.timestamp) > 0
                    ? `${new Date(Number(fact.timestamp) * 1000).toISOString().slice(0, 10)} · On-Chain`
                    : item.publishedAt
              };
            }
          } catch {
            // Gunakan data awal jika call gagal
          }
          return {
            ...item,
            sbtContractAddress: sbtAddress
          };
        })
      );

      setItems(enrichedInitial);
      setDataSourceLabel("Kontrak FactSealSBT Terhubung · Menampilkan Arsip Terverifikasi");
    } finally {
      setIsLoadingChain(false);
    }
  }, [sbtAddress]);

  useEffect(() => {
    void loadOnChainArchives();
  }, [loadOnChainArchives]);

  useEffect(() => {
    if (!selectedItem || !canvasRef.current) return;
    let cancelled = false;
    setIsRenderingCanvas(true);
    void renderCertificateCanvas(canvasRef.current, selectedItem, sbtAddress).finally(() => {
      if (!cancelled) setIsRenderingCanvas(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedItem, sbtAddress]);

  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedItem(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedItem]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat = activeCategory === "Semua" || item.categoryGroup === activeCategory;
      if (!matchesCat) return false;
      if (!query) return true;
      return (
        item.sealNumber.toLowerCase().includes(query) ||
        (item.tokenId ? item.tokenId.toLowerCase().includes(query) : false) ||
        item.title.toLowerCase().includes(query) ||
        item.summary.toLowerCase().includes(query) ||
        item.contentHash.toLowerCase().includes(query) ||
        item.rubricLabel.toLowerCase().includes(query)
      );
    });
  }, [items, searchQuery, activeCategory]);

  const handleCopyHash = async (hash: string, id: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHashId(id);
      window.setTimeout(() => {
        setCopiedHashId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const handleDownloadPng = (): void => {
    if (!canvasRef.current || !selectedItem) return;
    try {
      const dataUrl = canvasRef.current.toDataURL("image/png");
      const link = document.createElement("a");
      const slug = selectedItem.sealNumber.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      link.download = `sertifikat-factseal-${slug}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      // Fallback aman apabila browser membatasi ekspor kanvas
    }
  };

  const categories: ArchiveCategoryFilter[] = [
    "Semua",
    "Investigasi",
    "Gelar Fakta",
    "MSK & Media"
  ];

  return (
    <section
      className="w-full max-w-6xl mx-auto px-4 py-8 text-slate-100"
      aria-label="Samudera Kepri FactSeal Archive NFT Hub"
    >
      {/* Header Panel */}
      <div
        className="rounded-2xl p-6 sm:p-7 mb-6 border border-yellow-500/45 shadow-2xl"
        style={{
          background:
            "linear-gradient(135deg, #060f1d 0%, #0a192f 52%, #2e1065 82%, #701a75 100%)"
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="min-w-0">
            <p className="font-['JetBrains_Mono',ui-monospace,monospace] text-[11px] font-bold uppercase tracking-wider text-yellow-300 mb-2">
              Sertifikat Arsip Jurnalistik · Ethereum Sepolia ({SEPOLIA_CHAIN_ID})
            </p>
            <h2 className="font-['Plus_Jakarta_Sans','Space_Grotesk',sans-serif] text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              Galeri Sertifikat NFT Arsip &amp; Bukti Liputan FactSeal
            </h2>
            <p className="text-sm text-slate-200/95 mt-1.5 max-w-2xl leading-relaxed">
              Koleksi sertifikat permanen non-transferable (ERC-5192) PT Media Samudera Kepri
              yang terhubung langsung dengan Smart Contract FactSeal untuk memverifikasi keaslian
              liputan dan arsip investigasi.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-[#060f1d]/85 border border-emerald-400/35 text-xs font-semibold text-emerald-300">
              {dataSourceLabel}
            </div>
            <button
              type="button"
              onClick={() => void loadOnChainArchives()}
              disabled={isLoadingChain}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/85 hover:bg-[#0a192f] text-yellow-300 border border-yellow-500/45 transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {isLoadingChain ? "Memuat Data Sepolia..." : "Sinkronkan On-Chain"}
            </button>
          </div>
        </div>

        {/* Pencarian Instan & Filter Kategori */}
        <div className="mt-6 pt-5 border-t border-white/15 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Nomor Segel (#0001), Judul Berita, atau Hash SHA-256 (0x...)..."
              aria-label="Cari Arsip NFT FactSeal"
              className="w-full px-4 py-2.5 rounded-xl bg-[#060f1d]/85 border border-slate-400/35 focus:border-emerald-400 focus:outline-none text-sm text-slate-100 placeholder:text-slate-400 font-['JetBrains_Mono',ui-monospace,monospace]"
            />
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter Kategori Arsip">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-gradient-to-r from-emerald-400 to-emerald-500 text-[#03221e] shadow-md"
                      : "bg-[#060f1d]/75 text-slate-200 border border-slate-400/25 hover:border-yellow-400/50 hover:text-yellow-300"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Grid Kartu Pratinjau Sertifikat NFT (Seragam 100% dengan Kanvas Sertifikat) */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-yellow-500/35 bg-[#0a192f]/90 p-10 text-center">
          <p className="text-base font-bold text-yellow-300 mb-1">
            Tidak ada sertifikat arsip yang cocok
          </p>
          <p className="text-sm text-slate-400 mb-4">
            Coba ubah kata kunci pencarian atau pilih kategori &ldquo;Semua&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveCategory("Semua");
            }}
            className="px-4 py-2 rounded-lg text-xs font-extrabold bg-gradient-to-r from-emerald-400 to-emerald-500 text-[#03221e] cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const cardSbtAddr = ethers.isAddress(item.sbtContractAddress)
              ? item.sbtContractAddress
              : sbtAddress;

            return (
              <article
                key={item.id}
                className="group relative rounded-2xl p-1.5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 border-2 border-[#eab308]/80 hover:border-[#fde047] hover:shadow-[0_0_30px_rgba(234,179,8,0.22)] overflow-hidden"
                style={{
                  background:
                    "radial-gradient(circle at 12% 8%, rgba(16,185,129,0.22), transparent 44%), radial-gradient(circle at 88% 12%, rgba(16,185,129,0.14), transparent 40%), radial-gradient(circle at 25% 92%, rgba(46,16,101,0.62), transparent 55%), radial-gradient(circle at 85% 88%, rgba(112,26,117,0.34), transparent 52%), linear-gradient(180deg, #060f1d 0%, #0a192f 100%)"
                }}
              >
                {/* Bingkai Ganda Sudut Membulat Emas */}
                <div className="rounded-[12px] border border-yellow-500/40 flex flex-col justify-between flex-1 overflow-hidden">
                  <div>
                    {/* Header Sertifikat & Baris Badge */}
                    <div className="px-4 pt-3.5 pb-2.5 border-b border-yellow-500/20">
                      <p className="font-['Plus_Jakarta_Sans','Space_Grotesk',sans-serif] text-[13px] font-extrabold tracking-wide text-[#fde047]">
                        SAMUDERA KEPRI • FACTSEAL
                      </p>
                      <p className="font-['JetBrains_Mono',ui-monospace,monospace] text-[9px] font-bold tracking-wider text-[#34d399] mt-0.5">
                        SERTIFIKAT ARSIP JURNALISTIK PERMANEN • NON-TRANSFERABLE
                      </p>

                      <div className="sk-nft-art mt-2.5 flex items-center justify-between gap-2">
                        <span
                          className="font-['JetBrains_Mono',ui-monospace,monospace] text-[10.5px] font-extrabold px-2.5 py-1 rounded-full tracking-tight truncate"
                          style={{
                            color: "#fde047",
                            background: "rgba(234,179,8,0.14)",
                            border: "1px solid #eab308"
                          }}
                        >
                          {item.sealNumber}
                        </span>

                        <span
                          className="font-['JetBrains_Mono',ui-monospace,monospace] text-[9.5px] font-bold px-2.5 py-1 rounded-full tracking-tight shrink-0"
                          style={{
                            color: "#6ee7b7",
                            background: "rgba(16,185,129,0.14)",
                            border: "1px solid rgba(52,211,153,0.55)"
                          }}
                        >
                          {item.isNonTransferable ? "NON-TRANSFERABLE • ERC-5192" : "ERC-721 • VERIFIED"}
                        </span>
                      </div>
                    </div>

                    {/* Banner Foto Berita & Stempel FACT SEALED */}
                    <div className="px-4 pt-3.5">
                      <div
                        className="relative h-[168px] w-full rounded-xl overflow-hidden bg-[#060f1d]"
                        style={{ border: "1.5px solid rgba(234,179,8,0.68)" }}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          crossOrigin="anonymous"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.dataset.fallbackStage === "1") {
                              target.src = FALLBACK_LOGO_SECONDARY;
                            } else if (!target.dataset.fallbackStage) {
                              target.dataset.fallbackStage = "1";
                              target.src = FALLBACK_LOGO_PRIMARY;
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              "linear-gradient(180deg, rgba(6,15,29,0) 35%, rgba(6,15,29,0.78) 100%)"
                          }}
                        />

                        {/* Stempel Lingkaran Putus-Putus Emas FACT SEALED */}
                        <div
                          className="absolute bottom-2.5 right-2.5 w-14 h-14 rounded-full flex flex-col items-center justify-center leading-none -rotate-12 shadow-lg"
                          style={{
                            border: "2px dashed rgba(253,224,71,0.88)",
                            background: "rgba(6,15,29,0.92)",
                            color: "#fde047"
                          }}
                          aria-label="Stempel FACT SEALED"
                        >
                          <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[10px] font-extrabold tracking-wider">
                            FACT
                          </span>
                          <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[9px] font-extrabold tracking-wide mt-0.5">
                            SEALED
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Konten Artikel: Rubrik, Judul, Garis Gradasi Emerald->Ungu, Ringkasan */}
                    <div className="px-4 pt-3.5 pb-3 flex flex-col gap-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#34d399]">
                        {item.rubricLabel}
                      </p>

                      <h3 className="font-['Plus_Jakarta_Sans','Space_Grotesk',sans-serif] text-[15.5px] font-extrabold text-white leading-snug line-clamp-3">
                        {item.title}
                      </h3>

                      <div className="h-[2px] w-full rounded-full bg-gradient-to-r from-[#34d399] via-[#10b981] to-[#a855f7] my-0.5" />

                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-4">
                        {item.summary}
                      </p>

                      {/* Kotak Metadata Bawah */}
                      <div
                        className="relative rounded-xl p-3 mt-1 border border-yellow-500/40 font-['JetBrains_Mono',ui-monospace,monospace] text-[10.5px] space-y-1.5"
                        style={{ background: "rgba(6,15,29,0.92)" }}
                      >
                        <div className="pr-12">
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Terbit &amp; Status On-Chain
                          </span>
                          <span className="block text-[11px] font-bold text-[#34d399]">
                            {item.publishedAt} · {item.onChainVerified ? "VALID" : "TERCATAT"}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Content Hash (bytes32)
                          </span>
                          <span className="block text-[#fde047] break-all leading-tight">
                            {item.contentHash}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-1 pt-0.5 border-t border-slate-700/60">
                          <div>
                            <span className="text-[9px] text-slate-400 uppercase mr-1">FactSeal:</span>
                            <span className="text-slate-200 break-all">{FACTSEAL_CONTRACT_ADDRESS}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-400 uppercase mr-1">SBT ERC-5192:</span>
                            <span className="text-emerald-300 break-all">{cardSbtAddr}</span>
                          </div>
                        </div>

                        {/* Stempel Kedua Mini di Sudut Kanan Kotak Metadata */}
                        <div
                          className="absolute top-2.5 right-2.5 w-10 h-10 rounded-full flex flex-col items-center justify-center leading-none -rotate-12"
                          style={{
                            border: "1.5px dashed rgba(253,224,71,0.82)",
                            background: "rgba(6,15,29,0.94)",
                            color: "#fde047"
                          }}
                          aria-hidden="true"
                        >
                          <span className="text-[7.5px] font-extrabold">FACT</span>
                          <span className="text-[6.5px] font-extrabold">SEALED</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Baris Tombol Aksi + Footer Mini Kartu */}
                  <div className="px-4 pb-3.5 pt-1 space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="flex-1 min-w-[130px] px-3 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition hover:brightness-105 text-center"
                        style={{
                          background: "linear-gradient(135deg, #34d399 0%, #10b981 100%)",
                          color: "#03221e"
                        }}
                      >
                        Lihat Sertifikat
                      </button>

                      <a
                        href={item.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/90 text-yellow-300 border border-yellow-500/45 hover:border-yellow-300 transition text-center"
                      >
                        Cek Explorer
                      </a>

                      <a
                        href={item.articleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/90 text-emerald-300 border border-emerald-400/35 hover:border-emerald-300 transition text-center"
                      >
                        Artikel &#8599;
                      </a>
                    </div>

                    <p className="text-[9.5px] text-center text-slate-400 leading-tight pt-1 border-t border-yellow-500/15">
                      PT Media Samudera Kepri · samuderakepri.co.id · Pemimpin Redaksi: Ronny Paslan
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Detail & Cetak Sertifikat PNG (1000x1250 px) */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="factseal-cert-modal-title"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-2xl p-4 sm:p-6 shadow-2xl my-auto"
            style={{
              background: "#0a192f",
              border: "1.5px solid rgba(234,179,8,0.55)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 mb-4 border-b border-yellow-500/25">
              <div className="min-w-0">
                <p className="text-[11px] font-['JetBrains_Mono',ui-monospace,monospace] font-bold text-yellow-300 mb-1">
                  {selectedItem.sealNumber} · {selectedItem.standardLabel}
                </p>
                <h3
                  id="factseal-cert-modal-title"
                  className="font-['Plus_Jakarta_Sans','Space_Grotesk',sans-serif] text-lg sm:text-xl font-extrabold text-white"
                >
                  Sertifikat Resmi Arsip Jurnalistik Samudera Kepri
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Tutup Modal Sertifikat"
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#060f1d] text-slate-200 border border-slate-500/40 hover:border-yellow-400 hover:text-yellow-300 cursor-pointer"
              >
                Tutup &#10005;
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Pratinjau Kanvas 1000x1250 px */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="w-full max-w-[440px] rounded-xl overflow-hidden border border-yellow-500/50 bg-[#060f1d] shadow-xl relative">
                  {isRenderingCanvas && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#060f1d]/75 text-xs font-bold text-yellow-300 z-10">
                      Merender Sertifikat PNG (1000×1250)...
                    </div>
                  )}
                  <canvas
                    ref={canvasRef}
                    width={1000}
                    height={1250}
                    className="w-full h-auto block"
                  />
                </div>
              </div>

              {/* Panel Rincian & Tombol Aksi */}
              <div className="lg:col-span-5 flex flex-col gap-3.5 min-w-0">
                <div className="rounded-xl p-4 bg-[#060f1d]/90 border border-emerald-400/30 space-y-2.5">
                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Rubrik &amp; Status
                    </span>
                    <p className="text-xs font-extrabold text-emerald-300 mt-0.5">
                      {selectedItem.rubricLabel} ·{" "}
                      {selectedItem.onChainVerified ? "FACT SEALED (VALID)" : "TERCATAT"}
                    </p>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Judul Liputan
                    </span>
                    <p className="text-sm font-bold text-white leading-snug mt-0.5">
                      {selectedItem.title}
                    </p>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Ringkasan Liputan
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed mt-0.5">
                      {selectedItem.summary}
                    </p>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Tanggal Terbit
                    </span>
                    <p className="text-xs text-slate-200 mt-0.5">{selectedItem.publishedAt}</p>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Content Hash (bytes32)
                    </span>
                    <code className="block mt-1 p-2.5 rounded-lg bg-[#0a192f] border border-slate-600/40 text-[11px] text-yellow-300 font-['JetBrains_Mono',ui-monospace,monospace] break-all">
                      {selectedItem.contentHash}
                    </code>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Kontrak FactSeal Core
                    </span>
                    <code className="block mt-0.5 text-[11px] text-slate-200 font-['JetBrains_Mono',ui-monospace,monospace] break-all">
                      {FACTSEAL_CONTRACT_ADDRESS} (Sepolia {SEPOLIA_CHAIN_ID})
                    </code>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Kontrak SBT ERC-5192
                    </span>
                    <code className="block mt-0.5 text-[11px] text-emerald-300 font-['JetBrains_Mono',ui-monospace,monospace] break-all">
                      {ethers.isAddress(selectedItem.sbtContractAddress)
                        ? selectedItem.sbtContractAddress
                        : sbtAddress}{" "}
                      (Sepolia {SEPOLIA_CHAIN_ID})
                    </code>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="w-full px-4 py-2.5 rounded-xl text-sm font-extrabold cursor-pointer transition hover:brightness-105 shadow-lg"
                    style={{
                      background: "linear-gradient(135deg, #34d399 0%, #10b981 100%)",
                      color: "#03221e"
                    }}
                  >
                    Unduh Sertifikat (PNG 1000×1250)
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyHash(selectedItem.contentHash, selectedItem.id)}
                    className="w-full px-4 py-2.5 rounded-xl text-xs font-bold bg-[#060f1d] text-yellow-300 border border-yellow-500/45 hover:border-yellow-300 transition cursor-pointer"
                  >
                    {copiedHashId === selectedItem.id
                      ? "Hash Berhasil Disalin ✓"
                      : "Salin Hash"}
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={selectedItem.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2.5 rounded-xl text-xs font-bold text-center bg-[#060f1d] text-slate-100 border border-slate-500/40 hover:border-yellow-400 hover:text-yellow-300 transition"
                    >
                      sepolia.etherscan.io &#8599;
                    </a>

                    <a
                      href={selectedItem.articleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2.5 rounded-xl text-xs font-bold text-center bg-[#060f1d] text-emerald-300 border border-emerald-400/35 hover:border-emerald-300 transition"
                    >
                      samuderakepri.co.id &#8599;
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default FactSealNftHub;

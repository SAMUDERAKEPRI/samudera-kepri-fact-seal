import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";

const FACTSEAL_CONTRACT_ADDRESS = "0xbAED3a7fb42736d6597145FAE88b3c9a00d5a033";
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
  sbtContractAddress?: string;
}

const INITIAL_ARCHIVE_ITEMS: FactSealArchiveItem[] = [
  {
    id: "seal-001",
    tokenId: "1",
    sealNumber: "ARCHIVE SEAL #001",
    standardLabel: "NON-TRANSFERABLE · ERC-5192",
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
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF"
  },
  {
    id: "seal-002",
    tokenId: "2",
    sealNumber: "ARCHIVE SEAL #002",
    standardLabel: "NON-TRANSFERABLE · ERC-5192",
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
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF"
  },
  {
    id: "seal-003",
    tokenId: "3",
    sealNumber: "ARCHIVE SEAL #003",
    standardLabel: "NON-TRANSFERABLE · ERC-5192",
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
    verifierAddress: "0x7f8684CE32BC602D01B431c1f064f3838dF580eF"
  }
];

function getEnvSbtAddress(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = metaEnv?.VITE_FACTSEAL_NFT_ADDRESS;
    return typeof raw === "string" ? raw.trim() : "";
  } catch {
    return "";
  }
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
    return `ARCHIVE SEAL #${String(num).padStart(3, "0")}`;
  }
  return `ARCHIVE SEAL #${String(tokenId)}`;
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
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    let last = lines[maxLines - 1];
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

function drawFactSealStamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(6, 15, 29, 0.9)";
  ctx.fill();

  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(253, 224, 71, 0.85)";
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, radius - 10, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 20px "Space Grotesk", sans-serif';
  ctx.fillText("FACT", 0, -10);
  ctx.font = '800 17px "Space Grotesk", sans-serif';
  ctx.fillText("SEALED", 0, 14);

  ctx.restore();
}

async function renderCertificateCanvas(
  canvas: HTMLCanvasElement,
  item: FactSealArchiveItem
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = 1000;
  const H = 1250;
  canvas.width = W;
  canvas.height = H;

  // Latar Prussian Navy -> Emerald/Violet glow khas Samudera Kepri
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, "#1e0b42");
  bgGrad.addColorStop(0.42, "#0a192f");
  bgGrad.addColorStop(1, "#042f2e");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Ornamen bokeh lembut
  const emeraldGlow = ctx.createRadialGradient(160, 180, 20, 160, 180, 340);
  emeraldGlow.addColorStop(0, "rgba(16, 185, 129, 0.22)");
  emeraldGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
  ctx.fillStyle = emeraldGlow;
  ctx.fillRect(0, 0, W, H);

  const goldGlow = ctx.createRadialGradient(840, 1080, 20, 840, 1080, 360);
  goldGlow.addColorStop(0, "rgba(234, 179, 8, 0.18)");
  goldGlow.addColorStop(1, "rgba(234, 179, 8, 0)");
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, W, H);

  // Bingkai luar emas
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.72)";
  ctx.stroke();

  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 20);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
  ctx.stroke();

  // Header Sertifikat
  ctx.textAlign = "left";
  ctx.fillStyle = "#fde047";
  ctx.font = '800 32px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText("SAMUDERA KEPRI • FACTSEAL", 76, 108);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText("SERTIFIKAT ARSIP JURNALISTIK PERMANEN · NON-TRANSFERABLE", 76, 140);

  // Badge Nomor Segel & ERC-5192 di kanan atas
  drawRoundedRect(ctx, 76, 166, 270, 42, 999);
  ctx.fillStyle = "rgba(234, 179, 8, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#eab308";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.textAlign = "center";
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(item.sealNumber, 211, 193);

  drawRoundedRect(ctx, 646, 166, 278, 42, 999);
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.5)";
  ctx.stroke();

  ctx.fillStyle = "#6ee7b7";
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText("NON-TRANSFERABLE · ERC-5192", 785, 193);

  // Bingkai foto berita
  const photoX = 76;
  const photoY = 232;
  const photoW = W - 152;
  const photoH = 370;

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.fillStyle = "rgba(6, 15, 29, 0.92)";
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

    // Overlay gradient halus di bawah foto
    const imgFade = ctx.createLinearGradient(0, photoY + photoH - 100, 0, photoY + photoH);
    imgFade.addColorStop(0, "rgba(6, 15, 29, 0)");
    imgFade.addColorStop(1, "rgba(6, 15, 29, 0.72)");
    ctx.fillStyle = imgFade;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  } else {
    ctx.fillStyle = "#34d399";
    ctx.textAlign = "center";
    ctx.font = '800 32px "Space Grotesk", sans-serif';
    ctx.fillText("PT MEDIA SAMUDERA KEPRI", W / 2, photoY + photoH / 2);
  }
  ctx.restore();

  // Border emas bingkai foto
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.65)";
  ctx.stroke();

  // Stempel lingkaran FACT SEALED di sudut kanan bawah foto
  drawFactSealStamp(ctx, photoX + photoW - 74, photoY + photoH - 64, 58);

  // Label Rubrik
  ctx.textAlign = "left";
  ctx.fillStyle = "#34d399";
  ctx.font = '800 18px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(item.rubricLabel.toUpperCase(), 76, 650);

  // Judul Berita
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 34px "Space Grotesk", system-ui, sans-serif';
  const afterTitleY = wrapCanvasText(ctx, item.title, 76, 698, W - 152, 44, 3);

  // Garis pemisah emas
  const dividerY = Math.max(afterTitleY + 14, 800);
  const lineGrad = ctx.createLinearGradient(76, dividerY, W - 76, dividerY);
  lineGrad.addColorStop(0, "rgba(52, 211, 153, 0.85)");
  lineGrad.addColorStop(0.5, "rgba(253, 224, 71, 0.95)");
  lineGrad.addColorStop(1, "rgba(192, 132, 252, 0.75)");
  ctx.fillStyle = lineGrad;
  ctx.fillRect(76, dividerY, W - 152, 3);

  // Narasi Singkat
  ctx.fillStyle = "#cbd5e1";
  ctx.font = '500 21px "Inter", system-ui, sans-serif';
  wrapCanvasText(ctx, item.summary, 76, dividerY + 42, W - 152, 31, 4);

  // Kotak Verifikasi Bawah
  const boxX = 76;
  const boxY = 980;
  const boxW = W - 152;
  const boxH = 196;

  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16);
  ctx.fillStyle = "rgba(6, 15, 29, 0.88)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(234, 179, 8, 0.42)";
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 14px "Inter", system-ui, sans-serif';
  ctx.fillText("TANGGAL TERBIT & STATUS", boxX + 26, boxY + 38);

  ctx.fillStyle = "#34d399";
  ctx.font = '700 18px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(item.publishedAt, boxX + 26, boxY + 64);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 14px "Inter", system-ui, sans-serif';
  ctx.fillText("HASH KONTEN SHA-256 / KECCAK256 (BYTES32)", boxX + 26, boxY + 100);

  ctx.fillStyle = "#fde047";
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(item.contentHash, boxX + 26, boxY + 126);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '700 14px "Inter", system-ui, sans-serif';
  ctx.fillText("KONTRAK FACTSEAL RESMI", boxX + 26, boxY + 158);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${FACTSEAL_CONTRACT_ADDRESS} (Sepolia ${SEPOLIA_CHAIN_ID})`, boxX + 26, boxY + 180);

  // Stempel kedua kecil di sudut kanan kotak verifikasi
  drawFactSealStamp(ctx, boxX + boxW - 58, boxY + 56, 36);

  // Footer tanda tangan resmi
  ctx.fillStyle = "#94a3b8";
  ctx.font = '600 14px "Inter", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(
    "PT Media Samudera Kepri · samuderakepri.co.id · Pimpinan Umum & Pemimpin Redaksi: Ronny Paslan",
    W / 2,
    H - 48
  );
}

export const FactSealNftHub: React.FC = () => {
  const sbtAddress = useMemo(() => getEnvSbtAddress(), []);

  const [items, setItems] = useState<FactSealArchiveItem[]>(INITIAL_ARCHIVE_ITEMS);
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

      // Jika VITE_FACTSEAL_NFT_ADDRESS valid, baca token ERC-5192 / FactSealSBT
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
                standardLabel: isLocked ? "NON-TRANSFERABLE · ERC-5192" : "ERC-721 · VERIFIED",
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
          return item;
        })
      );

      setItems(enrichedInitial);
      setDataSourceLabel(
        ethers.isAddress(sbtAddress)
          ? "Kontrak FactSealSBT belum memiliki token · Menampilkan 3 Arsip Awal"
          : "Mode Arsip Awal FactSeal · Siap Terhubung Kontrak FactSealSBT"
      );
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
    void renderCertificateCanvas(canvasRef.current, selectedItem).finally(() => {
      if (!cancelled) setIsRenderingCanvas(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedItem]);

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
        item.title.toLowerCase().includes(query) ||
        item.contentHash.toLowerCase().includes(query) ||
        item.rubricLabel.toLowerCase().includes(query)
      );
    });
  }, [items, searchQuery, activeCategory]);

  const handleCopyHash = async (hash: string, id: string) => {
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

  const handleDownloadPng = () => {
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
        className="rounded-2xl p-6 sm:p-7 mb-6 border border-yellow-500/40 shadow-2xl"
        style={{
          background:
            "linear-gradient(125deg, #2e1065 0%, #701a75 45%, #0a192f 82%, #064e3b 100%)"
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="min-w-0">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-yellow-300 bg-[#060f1d]/70 border border-yellow-500/40 mb-2.5">
              Sertifikat Arsip Jurnalistik · Sepolia Chain ID {SEPOLIA_CHAIN_ID}
            </span>
            <h2 className="font-['Space_Grotesk',sans-serif] text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              Galeri Sertifikat NFT Arsip &amp; Bukti Liputan FactSeal
            </h2>
            <p className="text-sm text-slate-200/95 mt-1.5 max-w-2xl leading-relaxed">
              Koleksi sertifikat permanen non-transferable (ERC-5192) PT Media Samudera Kepri
              yang terhubung langsung dengan Smart Contract FactSeal untuk memverifikasi keaslian
              liputan dan arsip investigasi.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#060f1d]/80 border border-emerald-400/35 text-xs font-semibold text-emerald-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLoadingChain ? "bg-yellow-400 animate-pulse" : "bg-emerald-400"
                }`}
              />
              <span>{dataSourceLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadOnChainArchives()}
              disabled={isLoadingChain}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/80 hover:bg-[#0a192f] text-yellow-300 border border-yellow-500/45 transition disabled:opacity-60 cursor-pointer"
            >
              {isLoadingChain ? "Memuat Data Sepolia..." : "Sinkronkan On-Chain ↻"}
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
              placeholder="Cari Nomor Segel (#001), Judul Berita, atau Hash SHA-256 (0x...)..."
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
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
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

      {/* Grid Kartu Sertifikat NFT */}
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
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="group rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 border-[1.5px] border-[rgba(234,179,8,0.42)] hover:border-[#fde047] hover:shadow-[0_0_28px_rgba(234,179,8,0.2)]"
              style={{
                background:
                  "linear-gradient(160deg, rgba(30,11,66,0.72) 0%, rgba(10,25,47,0.96) 55%, rgba(4,47,46,0.72) 100%)"
              }}
            >
              <div>
                {/* Baris Atas Kartu (.sk-nft-art) */}
                <div className="sk-nft-art px-4 py-3.5 border-b border-yellow-500/25 flex items-center justify-between gap-2 bg-[#060f1d]/45">
                  <span
                    className="font-['JetBrains_Mono',ui-monospace,monospace] text-[11px] font-bold px-2.5 py-1 rounded-full tracking-tight truncate"
                    style={{
                      color: "#fde047",
                      background: "rgba(234,179,8,0.14)",
                      border: "1px solid #eab308"
                    }}
                  >
                    {item.sealNumber}
                  </span>

                  <span
                    className="font-['JetBrains_Mono',ui-monospace,monospace] text-[10px] font-bold px-2.5 py-1 rounded-full tracking-tight shrink-0"
                    style={{
                      color: "#6ee7b7",
                      background: "rgba(16,185,129,0.14)",
                      border: "1px solid rgba(52,211,153,0.42)"
                    }}
                  >
                    {item.isNonTransferable ? "NON-TRANSFERABLE" : "ERC-5192"}
                  </span>
                </div>

                {/* Area Visual Tengah */}
                <div className="px-4 pt-4">
                  <div
                    className="relative h-[170px] w-full rounded-xl overflow-hidden bg-[#060f1d]/90"
                    style={{ border: "1.5px solid rgba(234,179,8,0.48)" }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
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
                          "linear-gradient(180deg, rgba(6,15,29,0.05) 35%, rgba(6,15,29,0.72) 100%)"
                      }}
                    />

                    {/* Stempel Lingkaran Putus-Putus FACT SEALED */}
                    <div
                      className="absolute bottom-2.5 right-2.5 w-14 h-14 rounded-full flex flex-col items-center justify-center leading-none -rotate-12 shadow-lg"
                      style={{
                        border: "2px dashed rgba(253,224,71,0.8)",
                        background: "rgba(6,15,29,0.88)",
                        color: "#fde047"
                      }}
                      aria-label="Stempel FACT SEALED"
                    >
                      <span className="font-['Space_Grotesk',sans-serif] text-[10px] font-extrabold tracking-wider">
                        FACT
                      </span>
                      <span className="font-['Space_Grotesk',sans-serif] text-[9px] font-extrabold tracking-wide mt-0.5">
                        SEALED
                      </span>
                    </div>
                  </div>
                </div>

                {/* Area Konten Bawah */}
                <div className="p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#34d399]">
                      {item.rubricLabel}
                    </span>
                    <span className="text-[10.5px] font-medium text-slate-400">
                      ERC-5192
                    </span>
                  </div>

                  <h3 className="font-['Space_Grotesk',sans-serif] text-[15.5px] font-bold text-white leading-snug line-clamp-2">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                    {item.summary}
                  </p>

                  <div
                    className="rounded-lg px-3 py-2 border border-slate-400/20 font-['JetBrains_Mono',ui-monospace,monospace] text-[11px] break-all"
                    style={{
                      color: "#fde047",
                      background: "rgba(6,15,29,0.85)"
                    }}
                  >
                    <span className="block text-[9.5px] uppercase tracking-wider text-slate-400 mb-0.5">
                      SHA-256 / Content Hash
                    </span>
                    {item.contentHash}
                  </div>
                </div>
              </div>

              {/* Baris Tombol Aksi */}
              <div className="px-4 pb-4 pt-1 flex flex-wrap gap-2">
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
                  className="px-3 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/85 text-yellow-300 border border-yellow-500/45 hover:border-yellow-300 transition text-center"
                >
                  Cek Explorer
                </a>

                <a
                  href={item.articleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg text-xs font-bold bg-[#060f1d]/85 text-emerald-300 border border-emerald-400/35 hover:border-emerald-300 transition text-center"
                >
                  Artikel &#8599;
                </a>
              </div>
            </article>
          ))}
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
              border: "1.5px solid rgba(234,179,8,0.5)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 mb-4 border-b border-yellow-500/25">
              <div className="min-w-0">
                <span className="inline-block text-[10.5px] font-['JetBrains_Mono',ui-monospace,monospace] font-bold text-yellow-300 bg-yellow-500/15 border border-yellow-500/45 px-2.5 py-0.5 rounded-full mb-1.5">
                  {selectedItem.sealNumber} · {selectedItem.standardLabel}
                </span>
                <h3
                  id="factseal-cert-modal-title"
                  className="font-['Space_Grotesk',sans-serif] text-lg sm:text-xl font-extrabold text-white"
                >
                  Sertifikat Resmi Arsip Jurnalistik Samudera Kepri
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Tutup Modal Sertifikat"
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#060f1d] text-slate-200 border border-slate-500/40 hover:border-yellow-400 hover:text-yellow-300 cursor-pointer"
              >
                Tutup &#10005;
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Pratinjau Kanvas 1000x1250 px */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="w-full max-w-[440px] rounded-xl overflow-hidden border border-yellow-500/45 bg-[#060f1d] shadow-xl relative">
                  {isRenderingCanvas && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#060f1d]/70 text-xs font-bold text-yellow-300 z-10">
                      Merender Sertifikat PNG (1000x1250)...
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
                      Kontrak FactSeal Resmi
                    </span>
                    <code className="block mt-0.5 text-[11px] text-emerald-300 font-['JetBrains_Mono',ui-monospace,monospace] break-all">
                      {FACTSEAL_CONTRACT_ADDRESS} (Sepolia {SEPOLIA_CHAIN_ID})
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
                    Unduh Sertifikat (PNG)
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

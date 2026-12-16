(function (globalScope) {
  "use strict";

  var isInFrontendDir =
    typeof window !== "undefined" &&
    window.location &&
    /\/frontend(\/|$)/i.test(window.location.pathname || "");

  var basePrefix = isInFrontendDir ? "../" : "./";

  var ASSETS = {
    coinPrimary: basePrefix + "public/assets/aistudio/con_samuderakepri_aaafc179.png",
    coinSecondary: basePrefix + "con%20samuderakepri.png",
    iconPrimary: basePrefix + "public/assets/aistudio/icon250_ef33c0f4.webp",
    iconSecondary: basePrefix + "icon250.webp"
  };

  var CHAIN_ID = 11155111;
  var CHAIN_NAME = "Ethereum Sepolia";
  var RPC_URLS = [
    "https://ethereum-sepolia-rpc.publicnode.com",
    "https://rpc.sepolia.org",
    "https://1rpc.io/sepolia"
  ];

  var FACTSEAL_CONTRACT_ADDRESS = "0xbAED3a7fb42736d6597145FAE88b3c9a00d5a033";
  var MSK_TOKEN_ADDRESS = "0x0DeF176EF6Bb5Ec6F7F398C367FdA58e9A522a1d";
  var PRIMARY_VERIFIER_ADDRESS = "0x7f8684CE32BC602D01B431c1f064f3838dF580eF";
  var FACTSEAL_NFT_ADDRESS =
    typeof globalScope.FACTSEAL_NFT_ADDRESS === "string"
      ? globalScope.FACTSEAL_NFT_ADDRESS.trim()
      : "";

  var MEDIA_SITE_URL = "https://www.samuderakepri.co.id/";
  var GLOBAL_HUB_URL = "https://hub-samuderakepri.web.app/";
  var EXPLORER_BASE_URL = "https://sepolia.etherscan.io";
  var GITHUB_URL = "https://github.com/SAMUDERAKEPRI/samudera-kepri-fact-seal";

  var ABIS = {
    FACT_SEAL: [
      "function totalSealed() view returns (uint256)",
      "function verifyFact(bytes32 contentHash) view returns (bool exists, bool isValid, string referenceUri, string category, address verifier, uint64 timestamp, string revokeReason)"
    ],
    MSK: [
      "function name() view returns (string)",
      "function symbol() view returns (string)",
      "function decimals() view returns (uint8)",
      "function totalSupply() view returns (uint256)",
      "function balanceOf(address account) view returns (uint256)"
    ],
    FACTSEAL_SBT: [
      "function name() view returns (string)",
      "function symbol() view returns (string)",
      "function totalSupply() view returns (uint256)",
      "function tokenByIndex(uint256 index) view returns (uint256)",
      "function tokenURI(uint256 tokenId) view returns (string)",
      "function ownerOf(uint256 tokenId) view returns (address)",
      "function locked(uint256 tokenId) view returns (bool)"
    ]
  };

  var INITIAL_NFT_ARCHIVES = [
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
      imageUrl: ASSETS.coinPrimary,
      articleUrl:
        "https://www.samuderakepri.co.id/pantauan-lapangan-indikasikan-aktivitas-gelper-di-sukaberenang-masih-beroperasi-kapolres-tanjungpinang-belum-beri-tanggapan/",
      explorerUrl: EXPLORER_BASE_URL + "/address/" + FACTSEAL_CONTRACT_ADDRESS,
      onChainVerified: true,
      isNonTransferable: true,
      verifierAddress: PRIMARY_VERIFIER_ADDRESS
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
      imageUrl: ASSETS.coinPrimary,
      articleUrl: "https://www.samuderakepri.co.id/category/investigasi/gelar-fakta/",
      explorerUrl: EXPLORER_BASE_URL + "/address/" + FACTSEAL_CONTRACT_ADDRESS,
      onChainVerified: true,
      isNonTransferable: true,
      verifierAddress: PRIMARY_VERIFIER_ADDRESS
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
      imageUrl: ASSETS.coinPrimary,
      articleUrl: MEDIA_SITE_URL,
      explorerUrl: EXPLORER_BASE_URL + "/address/" + FACTSEAL_CONTRACT_ADDRESS,
      onChainVerified: true,
      isNonTransferable: true,
      verifierAddress: PRIMARY_VERIFIER_ADDRESS
    }
  ];

  var DEFAULT_PORTAL_ARTICLES = [
    {
      id: "prod-4",
      title:
        "Pantauan Lapangan Indikasikan Aktivitas Gelper di Sukaberenang Masih Beroperasi, Kapolres Tanjungpinang Belum Beri Tanggapan",
      category: "Investigasi",
      publishState: "Sudah Tayang",
      dataType: "Produksi",
      referenceUri:
        "https://www.samuderakepri.co.id/pantauan-lapangan-indikasikan-aktivitas-gelper-di-sukaberenang-masih-beroperasi-kapolres-tanjungpinang-belum-beri-tanggapan/",
      contentHash: "0x2beb6b90e77ece32e5296b3e8c4f90fb4eee6b4e86532e132fab4b36d0fb3e76",
      verifier: PRIMARY_VERIFIER_ADDRESS,
      timestamp: 0,
      txHash: "0xab0c5de648b544a38dcfd43ca3c02f869a0608a184d2f70a1e6196203e702bde"
    },
    {
      id: "seed-1",
      title: "Uji Coba #1 — Gelar Fakta",
      category: "Gelar Fakta",
      publishState: "Sudah Tayang",
      dataType: "Uji Coba Awal",
      referenceUri: "https://www.samuderakepri.co.id/uji-coba-fact-seal",
      contentHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
      verifier: PRIMARY_VERIFIER_ADDRESS,
      timestamp: 1795282164,
      txHash: ""
    },
    {
      id: "seed-2",
      title: "Uji Coba #2 — Kabar Terkini",
      category: "Kabar Terkini",
      publishState: "Sudah Tayang",
      dataType: "Uji Coba Awal",
      referenceUri: "https://www.samuderakepri.co.id/uji-coba-kabar-terkini",
      contentHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
      verifier: PRIMARY_VERIFIER_ADDRESS,
      timestamp: 1795283952,
      txHash: ""
    },
    {
      id: "seed-3",
      title: "Uji Coba #3 — Investigasi",
      category: "Investigasi",
      publishState: "Sudah Tayang",
      dataType: "Uji Coba Awal",
      referenceUri: "https://www.samuderakepri.co.id/uji-coba-investigasi",
      contentHash: "0x3333333333333333333333333333333333333333333333333333333333333333",
      verifier: PRIMARY_VERIFIER_ADDRESS,
      timestamp: 1795284500,
      txHash: ""
    }
  ];

  var CATEGORY_REDIRECTS = {
    "Gelar Fakta": "https://www.samuderakepri.co.id/category/investigasi/gelar-fakta/",
    "Kabar Terkini": "https://www.samuderakepri.co.id/category/kabar-terkini/",
    "Investigasi": "https://www.samuderakepri.co.id/category/investigasi/"
  };

  var _cachedProvider = null;

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeSafeUrl(rawUrl, fallback) {
    var fb = fallback || MEDIA_SITE_URL;
    if (!rawUrl || typeof rawUrl !== "string") return fb;
    var trimmed = rawUrl.trim();
    if (!trimmed) return fb;
    if (trimmed.indexOf("ipfs://") === 0) {
      var ipfsPath = trimmed.slice("ipfs://".length).replace(/^ipfs\//i, "");
      return "https://ipfs.io/ipfs/" + ipfsPath;
    }
    if ((trimmed.indexOf("/") === 0 && trimmed.indexOf("//") !== 0) || trimmed.indexOf("./") === 0 || trimmed.indexOf("../") === 0) {
      return trimmed;
    }
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
      return fb;
    } catch (e) {
      return fb;
    }
  }

  function classifyCategoryGroup(rawCategory) {
    var lower = String(rawCategory || "").toLowerCase();
    if (lower.indexOf("gelar") !== -1 || lower.indexOf("fakta") !== -1) {
      return "Gelar Fakta";
    }
    if (
      lower.indexOf("msk") !== -1 ||
      lower.indexOf("media") !== -1 ||
      lower.indexOf("ekosistem") !== -1 ||
      lower.indexOf("edisi") !== -1
    ) {
      return "MSK & Media";
    }
    return "Investigasi";
  }

  function formatSealNumber(tokenId) {
    var num = Number(tokenId);
    if (isFinite(num) && num >= 0) {
      var padded = String(Math.floor(num));
      while (padded.length < 3) padded = "0" + padded;
      return "ARCHIVE SEAL #" + padded;
    }
    return "ARCHIVE SEAL #" + String(tokenId || "001");
  }

  function formatTimestamp(ts, locale) {
    var num = Number(ts || 0);
    if (!num) return "Tidak tercatat / 0";
    var d = new Date(num * 1000);
    return d.toLocaleString(locale || "id-ID") + " (" + num + ")";
  }

  function raceTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error("RPC timeout"));
      }, ms);
      promise.then(
        function (val) {
          clearTimeout(timer);
          resolve(val);
        },
        function (err) {
          clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  async function getProvider(forceRefresh) {
    if (_cachedProvider && !forceRefresh) return _cachedProvider;
    if (!globalScope.ethers) return null;
    for (var i = 0; i < RPC_URLS.length; i++) {
      var url = RPC_URLS[i];
      try {
        var provider = new globalScope.ethers.JsonRpcProvider(url, CHAIN_ID, {
          staticNetwork: true
        });
        await raceTimeout(provider.getBlockNumber(), 5500);
        _cachedProvider = provider;
        return provider;
      } catch (e) {
        // Fallback to next RPC endpoint
      }
    }
    return null;
  }

  function getFactSealContract(provider) {
    if (!provider || !globalScope.ethers) return null;
    return new globalScope.ethers.Contract(FACTSEAL_CONTRACT_ADDRESS, ABIS.FACT_SEAL, provider);
  }

  function getMskTokenContract(provider) {
    if (!provider || !globalScope.ethers) return null;
    return new globalScope.ethers.Contract(MSK_TOKEN_ADDRESS, ABIS.MSK, provider);
  }

  function getFactSealSbtContract(provider, customAddress) {
    if (!provider || !globalScope.ethers) return null;
    var target = (customAddress || FACTSEAL_NFT_ADDRESS || "").trim();
    if (!globalScope.ethers.isAddress(target)) return null;
    return new globalScope.ethers.Contract(target, ABIS.FACTSEAL_SBT, provider);
  }

  globalScope.SK_CONFIG = {
    CHAIN_ID: CHAIN_ID,
    CHAIN_NAME: CHAIN_NAME,
    RPC_URLS: RPC_URLS.slice(),
    FACTSEAL_CONTRACT_ADDRESS: FACTSEAL_CONTRACT_ADDRESS,
    MSK_TOKEN_ADDRESS: MSK_TOKEN_ADDRESS,
    PRIMARY_VERIFIER_ADDRESS: PRIMARY_VERIFIER_ADDRESS,
    FACTSEAL_NFT_ADDRESS: FACTSEAL_NFT_ADDRESS,
    MEDIA_SITE_URL: MEDIA_SITE_URL,
    GLOBAL_HUB_URL: GLOBAL_HUB_URL,
    EXPLORER_BASE_URL: EXPLORER_BASE_URL,
    GITHUB_URL: GITHUB_URL,
    ASSETS: ASSETS,
    ABIS: ABIS,
    INITIAL_NFT_ARCHIVES: INITIAL_NFT_ARCHIVES,
    DEFAULT_PORTAL_ARTICLES: DEFAULT_PORTAL_ARTICLES,
    CATEGORY_REDIRECTS: CATEGORY_REDIRECTS,
    esc: esc,
    normalizeSafeUrl: normalizeSafeUrl,
    classifyCategoryGroup: classifyCategoryGroup,
    formatSealNumber: formatSealNumber,
    formatTimestamp: formatTimestamp,
    getProvider: getProvider,
    getFactSealContract: getFactSealContract,
    getMskTokenContract: getMskTokenContract,
    getFactSealSbtContract: getFactSealSbtContract
  };
})(typeof window !== "undefined" ? window : globalThis);

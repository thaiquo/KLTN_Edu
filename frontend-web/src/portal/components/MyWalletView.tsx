import React, { useState, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Flame,
  Globe2,
  HelpCircle,
  History,
  Layers,
  LogOut,
  Network,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
  WalletCards,
} from "lucide-react";
import { EtherscanLink } from "../../components/common/EtherscanLink";
import { useWeb3Wallet } from "../../web3/useWeb3Wallet";
import { DEFAULT_CHAIN_ID, SUPPORTED_CHAINS, getContractAddresses } from "../../web3/web3Config";
import { apiRequest } from "../../api/client";
import { userApi } from "../../api/user";
import { contractsApi, AgreementSummary, SettlementDto } from "../../api/contractsApi";
import { terminationsApi } from "../../api/terminationsApi";
import { TerminationRefundTracker } from "../../components/contract/TerminationRefundTracker";
import { useAuth } from "../../hooks/useAuth";

interface MyWalletViewProps {
  activeRole?: "student" | "tutor" | string;
  userEmail?: string;
}

export function MyWalletView({ activeRole = "student", userEmail }: MyWalletViewProps) {
  const {
    address,
    chainId,
    isConnected,
    isConnecting,
    error,
    ethBalance,
    usdcBalance,
    connectWallet,
    openWeb3Modal,
    disconnectWallet,
    switchNetwork,
    refreshBalances,
    signer,
  } = useWeb3Wallet();

  const [copied, setCopied] = useState(false);
  const [profileWalletCopied, setProfileWalletCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<"ALL" | "FUND" | "SETTLE" | "REFUND">("ALL");
  const [agreements, setAgreements] = useState<AgreementSummary[]>([]);
  const [settlements, setSettlements] = useState<SettlementDto[]>([]);
  const [txLogs, setTxLogs] = useState<any[]>([]);
  const [loadingAgreements, setLoadingAgreements] = useState(false);

  // Profile Wallet State
  const [profileWallet, setProfileWallet] = useState<string | null>(null);
  const [savingProfileWallet, setSavingProfileWallet] = useState(false);
  const [walletSaveSuccess, setWalletSaveSuccess] = useState<string | null>(null);
  const [walletSaveError, setWalletSaveError] = useState<string | null>(null);

  const isTutor = activeRole === "tutor";
  const activeChain = chainId ? SUPPORTED_CHAINS[chainId] : SUPPORTED_CHAINS[DEFAULT_CHAIN_ID];
  const contracts = getContractAddresses(chainId || DEFAULT_CHAIN_ID);

  const { user, refreshUser } = useAuth();

  // Fetch Profile to read linked wallet_address
  useEffect(() => {
    async function fetchUserProfile() {
      try {
        const profile: any = await userApi.getMe();
        if (profile?.walletAddress) {
          setProfileWallet(profile.walletAddress);
        } else {
          setProfileWallet("");
        }
      } catch (err) {
        console.warn("Could not load user profile wallet:", err);
        setProfileWallet("");
      }
    }
    fetchUserProfile();
  }, []);

  // Fetch Escrow Contracts & Detailed Transactions for User
  useEffect(() => {
    async function fetchUserAgreementsAndTxs(isSilent = false) {
      const email = userEmail || user?.email;
      if (!email && !user?.id) return;
      if (!isSilent) {
        setLoadingAgreements(true);
      }
      try {
        const [data, terminationCases] = await Promise.all([
          contractsApi.listAgreements({
            page: 0,
            size: 50,
          }).catch(() => null),
          terminationsApi.listRefunds().catch(() => []),
        ]);

        const list: AgreementSummary[] = data?.content || (Array.isArray(data) ? data : []);
        setAgreements(list);
        const agreementById = new Map(list.map((agreement) => [agreement.id, agreement]));

        // Build the financial ledger from confirmed settlements. Transaction
        // intents stay visible for diagnostics but are never presented as payouts.
        const allTxEvents: any[] = [];
        const allSettlements: SettlementDto[] = [];
        for (const ag of list.filter(a => a.onchainFunded && !a.legacyUnreconciled)) {
          try {
            const [rawTxs, agreementSettlements] = await Promise.all([
              contractsApi.getAgreementTransactions(ag.id).catch(() => []),
              contractsApi.getSettlements(ag.id).catch(() => []),
            ]);
            allSettlements.push(...agreementSettlements);

            for (const settlement of agreementSettlements) {
              const isSettled = settlement.status === "SETTLED";
              const isRefunded = settlement.status === "REFUNDED";
              const isProposed = settlement.status === "PROPOSED";
              const isFinalizing = settlement.status === "FINALIZE_PENDING" || settlement.status === "FAILED_RETRYABLE";
              const isDisputed = settlement.status === "DISPUTED" || settlement.status === "DISPUTE_OPENING";
              if (!isSettled && !isRefunded && !isProposed && !isFinalizing && !isDisputed) continue;

              let tutorAmt = Number(settlement.tutorAmountUsdc || 0);
              let platAmt = Number(settlement.platformAmountUsdc || 0);
              let studentRef = Number(settlement.studentRefundUsdc || 0);
              const sessionTotal = Number(settlement.amountUsdc || (tutorAmt + platAmt + studentRef));

              const isPendingOutcome = isProposed || isFinalizing || isDisputed;
              if (isPendingOutcome && Number(settlement.amountUsdc || 0) > 0) {
                const totalAmt = Number(settlement.amountUsdc);
                if (settlement.outcome === "BOTH_PRESENT") {
                  tutorAmt = Math.round(totalAmt * 0.85 * 100) / 100;
                  platAmt = Math.round(totalAmt * 0.15 * 100) / 100;
                  studentRef = 0;
                } else if (settlement.outcome === "STUDENT_ABSENT_TUTOR_PRESENT") {
                  tutorAmt = Math.round(totalAmt * 0.45 * 100) / 100;
                  platAmt = Math.round(totalAmt * 0.10 * 100) / 100;
                  studentRef = Math.round(totalAmt * 0.45 * 100) / 100;
                } else if (settlement.outcome === "TUTOR_ABSENT") {
                  tutorAmt = 0;
                  platAmt = 0;
                  studentRef = totalAmt;
                }
              }

              const txHash = isSettled || isRefunded
                ? settlement.finalizeTxHash
                : settlement.proposeTxHash;

              let actionName = "";
              let displayAmount: number = 0;
              let isDeduction = false;

              if (isTutor) {
                displayAmount = tutorAmt;
                if (isProposed) {
                  actionName = `Thu nhập Buổi #${settlement.sessionId} (${settlement.outcome}) · Đang chờ 24h`;
                } else if (isFinalizing) {
                  actionName = `Thu nhập Buổi #${settlement.sessionId} (${settlement.outcome}) · Đang giải ngân về ví`;
                } else if (isDisputed) {
                  actionName = `Thu nhập Buổi #${settlement.sessionId} (${settlement.outcome}) · Tạm giữ chờ phân xử khiếu nại`;
                } else if (settlement.status === "REFUNDED") {
                  actionName = `Buổi #${settlement.sessionId} (${settlement.outcome}) · Đã hoàn tiền cho học viên`;
                } else {
                  actionName = `Thu nhập Buổi #${settlement.sessionId} (${settlement.outcome}) · Đã về ví gia sư`;
                }
              } else {
                if (studentRef > 0) {
                  displayAmount = studentRef;
                  if (isProposed) {
                    actionName = `Đề xuất hoàn tiền Buổi #${settlement.sessionId} (${settlement.outcome}) · Chờ 24h`;
                  } else if (isFinalizing) {
                    actionName = `Hoàn tiền Buổi #${settlement.sessionId} (${settlement.outcome}) · Đang chuyển về ví`;
                  } else if (isDisputed) {
                    actionName = `Buổi #${settlement.sessionId} (${settlement.outcome}) · Đang trong quá trình khiếu nại`;
                  } else {
                    actionName = `Hoàn tiền Buổi #${settlement.sessionId} · Đã về ví học viên`;
                  }
                } else {
                  displayAmount = sessionTotal || (tutorAmt + platAmt);
                  isDeduction = true;
                  if (isProposed) {
                    actionName = `Đang chờ quyết toán Buổi #${settlement.sessionId} (Trừ tiền cọc)`;
                  } else if (isFinalizing) {
                    actionName = `Đang thực hiện quyết toán Buổi #${settlement.sessionId} (Trừ tiền cọc)`;
                  } else if (isDisputed) {
                    actionName = `Buổi #${settlement.sessionId} · Tạm giữ do có khiếu nại`;
                  } else {
                    actionName = `Đã trừ cọc thanh toán Buổi #${settlement.sessionId} (Gia sư & Phí)`;
                  }
                }
              }

              allTxEvents.push({
                id: `settlement-${settlement.id}`,
                agreementId: ag.id,
                className: ag.className || `Lớp học #${ag.classroomId}`,
                type: "SETTLE",
                actionName,
                txHash,
                amountUsdc: displayAmount,
                isDeduction,
                distribution: `Gia sư ${tutorAmt} / Nền tảng ${platAmt} / Hoàn HV ${studentRef} USDC`,
                status: settlement.status,
                disputeDeadline: settlement.disputeDeadline,
                // A terminal settlement must show the confirmation time, not the
                // earlier proposal creation time that starts the 24h window.
                createdAt: (isSettled || isRefunded)
                  ? (settlement.updatedAt || settlement.createdAt)
                  : settlement.createdAt,
              });
            }

            if (Array.isArray(rawTxs) && rawTxs.length > 0) {
              for (const tx of rawTxs) {
                if (tx.action === "FINALIZE") continue;
                const isDeposit = tx.action?.includes("DEPOSIT") || tx.action?.includes("FUND");
                allTxEvents.push({
                  id: tx.id || `tx-${tx.transactionHash}`,
                  agreementId: ag.id,
                  className: ag.className || `Lớp học #${ag.classroomId}`,
                  type: isDeposit ? "FUND" : "OTHER",
                  actionName: isDeposit
                    ? (isTutor ? "Học viên nạp tiền cọc Smart Contract" : "Đã nạp tiền cọc học phí vào Smart Contract")
                    : tx.action === 'CANCEL' ? 'Lệnh hủy hợp đồng đã gửi; tiền hoàn xem ở dòng hoàn cọc dư'
                    : (tx.action || "Giao dịch Escrow"),
                  txHash: tx.transactionHash,
                  amountUsdc: isDeposit ? (isTutor ? null : ag.totalAmountUsdc) : null,
                  isDeduction: isDeposit && !isTutor,
                  status: tx.status,
                  createdAt: tx.createdAt || ag.createdAt,
                });
              }
            }
          } catch (e) {
            console.warn(`Could not load txs for agreement ${ag.id}:`, e);
          }
        }

        for (const termination of terminationCases || []) {
          for (const item of termination.items || []) {
            if (item.status !== "COMPLETED" || !item.refundedUnits) continue;
            const agreement = agreementById.get(item.agreementId);
            if (!agreement || agreement.legacyUnreconciled || !agreement.onchainFunded) continue;
            const decimals = Number(item.tokenDecimals ?? 6);
            const refunded = Number(item.refundedUnits) / Math.pow(10, decimals);
            if (!Number.isFinite(refunded) || refunded <= 0) continue;
            allTxEvents.push({
              id: `termination-${termination.request.id}-${item.agreementId}`,
              agreementId: item.agreementId,
              className: agreement.className || `Lớp học #${agreement.classroomId}`,
              type: "REFUND",
              actionName: termination.request.wholeClass
                ? "Hoàn cọc chưa dùng do Admin hủy lớp"
                : "Hoàn cọc chưa dùng do chấm dứt hợp đồng",
              txHash: item.transactionHash,
              amountUsdc: refunded,
              isDeduction: false,
              distribution: termination.request.wholeClass
                ? "Hoàn unused escrow của hợp đồng trong lớp bị hủy"
                : "Hoàn unused escrow của hợp đồng cá nhân",
              status: item.status,
              createdAt: item.updatedAt || termination.request.createdAt,
            });
          }
        }
        setSettlements(allSettlements);
        setTxLogs(allTxEvents.sort((left, right) =>
          new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime()
        ));
      } catch (err) {
        console.warn("Could not load agreements for wallet overview:", err);
      } finally {
        if (!isSilent) {
          setLoadingAgreements(false);
        }
      }
    }
    fetchUserAgreementsAndTxs(false);
    const refreshTimer = window.setInterval(() => fetchUserAgreementsAndTxs(true), 30000);
    return () => window.clearInterval(refreshTimer);
  }, [userEmail, isTutor, user?.id, user?.email]);

  async function handleSaveDefaultWallet() {
    if (!address || !signer) return;
    setSavingProfileWallet(true);
    setWalletSaveSuccess(null);
    setWalletSaveError(null);
    try {
      const challenge = await userApi.walletChallenge(address);
      const signature = await signer.signMessage(challenge.message);
      const res: any = await userApi.updateWallet(address, challenge.challengeId, signature);
      setProfileWallet(res?.walletAddress || address);
      await refreshUser();
      setWalletSaveSuccess("Đã lưu địa chỉ ví này làm ví mặc định cho hồ sơ thành công!");
      setTimeout(() => setWalletSaveSuccess(null), 4000);
    } catch (err: any) {
      setWalletSaveError(err?.message || "Không thể lưu ví mặc định.");
    } finally {
      setSavingProfileWallet(false);
    }
  }

  async function handleUnlinkWallet() {
    setSavingProfileWallet(true);
    setWalletSaveSuccess(null);
    setWalletSaveError(null);
    try {
      if (!signer || !profileWallet || address?.toLowerCase() !== profileWallet.toLowerCase()) {
        throw new Error("Hãy kết nối ví đã liên kết để xác nhận gỡ ví.");
      }
      const challenge = await userApi.walletChallenge(profileWallet);
      const signature = await signer.signMessage(challenge.message);
      await userApi.updateWallet(null, challenge.challengeId, signature);
      setProfileWallet(null);
      await refreshUser();
      setWalletSaveSuccess("Đã gỡ liên kết ví mặc định khỏi hồ sơ.");
      setTimeout(() => setWalletSaveSuccess(null), 4000);
    } catch (err: any) {
      setWalletSaveError(err?.message || "Không thể gỡ liên kết ví.");
    } finally {
      setSavingProfileWallet(false);
    }
  }

  async function copyAddress() {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function copyProfileWallet() {
    if (!profileWallet) return;
    await navigator.clipboard.writeText(profileWallet);
    setProfileWalletCopied(true);
    window.setTimeout(() => setProfileWalletCopied(false), 1600);
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshBalances();
    } finally {
      setRefreshing(false);
    }
  }

  // Calculate statistics from agreements
  const totalEscrowDeposited = agreements
    .filter((a) => a.onchainFunded && !a.legacyUnreconciled)
    .reduce((acc, curr) => acc + (Number(curr.totalAmountUsdc ?? curr.totalAmount) || 0), 0);

  const escrowHoldingAmount = agreements
    .filter((a) => a.onchainFunded && !a.legacyUnreconciled)
    .reduce((acc, curr) => acc + (Number(curr.remainingDeposit) || 0), 0);

  // Tổng tiền học phí đã quyết toán cho Gia sư & Nền tảng (đã trừ cọc các buổi học đã hoàn tất)
  const totalSettledPaidAmount = useMemo(() => {
    const fromAgreements = agreements
      .filter((a) => a.onchainFunded && !a.legacyUnreconciled)
      .reduce((acc, curr) => acc + (Number(curr.releasedAmountUsdc) || 0), 0);
    const fromSettlements = settlements
      .filter((s) => s.status === "SETTLED")
      .reduce((total, s) => total + (Number(s.tutorAmountUsdc || 0) + Number(s.platformAmountUsdc || 0)), 0);
    return Math.max(fromAgreements, fromSettlements);
  }, [agreements, settlements]);

  const totalSessionRefundedAmount = useMemo(() =>
    settlements
      .filter((s) => s.status === "REFUNDED" || s.status === "SETTLED")
      .reduce((total, s) => total + Number(s.studentRefundUsdc || 0), 0), [settlements]);
  const totalTerminationRefundedAmount = useMemo(() =>
    txLogs.filter((entry) => String(entry.id).startsWith('termination-') && entry.status === 'COMPLETED')
      .reduce((total, entry) => total + Number(entry.amountUsdc || 0), 0), [txLogs]);
  const totalRefundedAmount = totalSessionRefundedAmount + totalTerminationRefundedAmount;

  const totalDisbursedAmount = settlements
    .filter((settlement) => settlement.status === "SETTLED")
    .reduce((total, settlement) => total + Number(settlement.tutorAmountUsdc || 0), 0);

  const totalPendingProposedAmount = settlements
    .filter((s) => s.status === "PROPOSED" || s.status === "FINALIZE_PENDING" || s.status === "FAILED_RETRYABLE")
    .reduce((total, s) => {
      let tutorAmt = Number(s.tutorAmountUsdc || 0);
      if (tutorAmt === 0 && Number(s.amountUsdc || 0) > 0) {
        if (s.outcome === "BOTH_PRESENT") {
          tutorAmt = Math.round(Number(s.amountUsdc) * 0.85 * 100) / 100;
        } else if (s.outcome === "STUDENT_ABSENT_TUTOR_PRESENT") {
          tutorAmt = Math.round(Number(s.amountUsdc) * 0.45 * 100) / 100;
        }
      }
      return total + tutorAmt;
    }, 0);

  const totalPendingRefundAmount = settlements
    .filter((s) => s.status === "PROPOSED" || s.status === "FINALIZE_PENDING" || s.status === "FAILED_RETRYABLE")
    .reduce((total, s) => {
      let refundAmt = Number(s.studentRefundUsdc || 0);
      if (refundAmt === 0 && Number(s.amountUsdc || 0) > 0) {
        if (s.outcome === "TUTOR_ABSENT") {
          refundAmt = Number(s.amountUsdc);
        } else if (s.outcome === "STUDENT_ABSENT_TUTOR_PRESENT") {
          refundAmt = Math.round(Number(s.amountUsdc) * 0.45 * 100) / 100;
        }
      }
      return total + refundAmt;
    }, 0);

  const pendingProposedCount = settlements.filter((s) => s.status === "PROPOSED" || s.status === "FINALIZE_PENDING" || s.status === "FAILED_RETRYABLE").length;
  const nextSettlementDeadline = settlements
    .filter((s) => s.status === "PROPOSED" && s.disputeDeadline)
    .map((s) => s.disputeDeadline as string)
    .sort((left, right) => new Date(left).getTime() - new Date(right).getTime())[0] || null;
  const formattedNextSettlementDeadline = nextSettlementDeadline
    ? new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
      }).format(new Date(nextSettlementDeadline))
    : null;

  return (
    <section className="mx-auto max-w-6xl pb-16 font-sans text-slate-800 space-y-8 select-none">
      {/* 1. Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-8 text-white shadow-2xl border border-slate-800/80">
        {/* Background ambient glow circles */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-black text-blue-200 backdrop-blur-md border border-white/10">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>Web3 Wallet Dashboard</span>
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider backdrop-blur-md border ${
                isTutor ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" : "bg-sky-500/20 text-sky-300 border-sky-500/30"
              }`}>
                {isTutor ? "Gia sư" : "Học viên"}
              </span>
            </div>

            <h1 className="font-display text-2xl font-black tracking-tight sm:text-3xl text-white">
              Ví Blockchain của tôi
            </h1>
            <p className="max-w-xl text-xs sm:text-sm font-medium text-slate-300/80 leading-relaxed">
              Quản lý tài khoản ví Web3, số dư mã thông báo ETH / USDC và theo dõi các giao dịch Hợp đồng Ký quỹ (Escrow) thời gian thực.
            </p>
          </div>

          {/* Connected Info or Connect Trigger */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {!isConnected ? (
              <button
                type="button"
                onClick={openWeb3Modal}
                disabled={isConnecting}
                className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-500/25 hover:from-blue-600 hover:to-indigo-700 hover:shadow-xl active:scale-95 transition-all disabled:opacity-50"
              >
                {isConnecting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <WalletCards className="h-4 w-4" />}
                <span>{isConnecting ? "Đang kết nối..." : "Kết nối ví Web3 / Web3Modal"}</span>
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3 rounded-2xl bg-white/10 p-3 px-4 backdrop-blur-md border border-white/10">
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <span className="block text-[10px] font-black uppercase tracking-wider text-emerald-300">
                        Ví public đang chọn
                      </span>
                      <span className="block max-w-sm break-all font-mono text-xs font-bold tracking-tight text-slate-100 select-text">
                        {address || ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={copyAddress}
                      title="Sao chép địa chỉ ví"
                      className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      disabled={refreshing}
                      title="Làm mới số dư"
                      className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-blue-400" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={disconnectWallet}
                      title="Ngắt kết nối"
                      className="p-1.5 rounded-lg text-rose-300 hover:text-rose-100 hover:bg-rose-500/20 transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 px-1">
                  <span className="flex items-center gap-1">
                    <Globe2 className="h-3.5 w-3.5 text-blue-400" />
                    {activeChain ? activeChain.name : `Chain ${chainId}`}
                  </span>
                  <EtherscanLink
                    address={address || undefined}
                    chainId={chainId || DEFAULT_CHAIN_ID}
                    label="Xem trên Etherscan"
                    className="text-blue-300 hover:text-white underline decoration-blue-400/50"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 shadow-sm animate-fade-in">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {walletSaveSuccess && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800 shadow-sm animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{walletSaveSuccess}</span>
          </div>
          <button type="button" onClick={() => setWalletSaveSuccess(null)} className="text-emerald-700 hover:underline">
            Đóng
          </button>
        </div>
      )}

      {walletSaveError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 shadow-sm animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{walletSaveError}</span>
          </div>
          <button type="button" onClick={() => setWalletSaveError(null)} className="text-rose-700 hover:underline">
            Đóng
          </button>
        </div>
      )}

      {/* 2. Profile Linked Web3 Wallet Card */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm hover:shadow-md transition-all space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-100">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-black text-slate-900">
                Ví Web3 Liên Kết Với Tài Khoản
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                Dùng để ký hợp đồng số EIP-712 và thực hiện các giao dịch ký quỹ / nhận học phí Escrow trên Blockchain.
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isConnected && address && (
              (!profileWallet || profileWallet.toLowerCase() !== address.toLowerCase()) ? (
                <button
                  type="button"
                  onClick={handleSaveDefaultWallet}
                  disabled={savingProfileWallet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-display font-black shadow-sm transition-all disabled:opacity-50"
                >
                  {savingProfileWallet ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{profileWallet ? "Cập nhật ví MetaMask này vào hồ sơ" : "Lưu ví MetaMask này vào hồ sơ"}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>MetaMask đã khớp với ví hồ sơ</span>
                </span>
              )
            )}

            {profileWallet && (
              <button
                type="button"
                onClick={handleUnlinkWallet}
                disabled={savingProfileWallet}
                className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
              >
                Gỡ liên kết
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-xs space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-blue-600">
              Ví public đang chọn trên MetaMask
            </span>
            {isConnected && address ? (
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-slate-900 select-text">{address}</span>
                <button
                  type="button"
                  onClick={copyAddress}
                  title="Sao chép ví đang chọn"
                  className="shrink-0 rounded-lg p-1.5 text-blue-600 hover:bg-blue-100"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            ) : (
              <span className="font-semibold text-slate-500">Chưa có ví Web3 nào được kết nối.</span>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ví public đã liên kết với hồ sơ
            </span>
            {profileWallet ? (
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-slate-900 select-text">{profileWallet}</span>
                <button
                  type="button"
                  onClick={copyProfileWallet}
                  title="Sao chép ví đã liên kết"
                  className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                >
                  {profileWalletCopied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
                <EtherscanLink address={profileWallet} chainId={chainId || DEFAULT_CHAIN_ID} />
              </div>
            ) : (
              <span className="italic font-semibold text-slate-400">Chưa lưu địa chỉ ví. Kết nối đúng tài khoản MetaMask rồi bấm "Lưu ví MetaMask này vào hồ sơ".</span>
            )}
          </div>
        </div>

        <p className="text-[11px] font-medium text-slate-500">
          Đây là địa chỉ ví public nên có thể hiển thị và sao chép an toàn. EduConnect không bao giờ yêu cầu khóa riêng hoặc cụm từ khôi phục ví.
        </p>

        {isConnected && address && profileWallet && profileWallet.toLowerCase() !== address.toLowerCase() && (
          <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0 space-y-1 text-xs font-semibold">
              <p className="font-black">Ví đang chọn chưa khớp với ví hồ sơ.</p>
              <p>Hãy mở MetaMask và chọn đúng tài khoản có địa chỉ:</p>
              <p className="break-all font-mono font-bold select-text">{profileWallet}</p>
            </div>
          </div>
        )}
      </div>

      {/* 2. Wallet Balances Grid */}
      <div className="grid gap-5 sm:grid-cols-2">
        {/* ETH Balance Card */}
        <div className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Phí Gas Native Token
              </span>
              <h3 className="font-display text-lg font-black text-slate-800">Số dư Ethereum (ETH)</h3>
            </div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-tr from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/20">
              <span className="font-mono text-xl font-bold">Ξ</span>
            </div>
          </div>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-black tracking-tight text-slate-900">
              {ethBalance}
            </span>
            <span className="font-mono text-sm font-extrabold text-indigo-600">ETH</span>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500">
            <span className="flex items-center gap-1 text-[11px]">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Dùng thanh toán Gas giao dịch
            </span>
            <a
              href="https://cloud.google.com/application/web3/faucet/ethereum/sepolia"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
            >
              <span>Google Cloud Web3 Faucet ETH</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* USDC Balance Card */}
        <div className="group relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/20 p-6 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                Học phí Stablecoin (ERC-20)
              </span>
              <h3 className="font-display text-lg font-black text-slate-800">Số dư USD Coin (USDC)</h3>
            </div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20">
              <CircleDollarSign className="h-6 w-6" />
            </div>
          </div>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-black tracking-tight text-emerald-900">
              {usdcBalance}
            </span>
            <span className="font-mono text-sm font-extrabold text-emerald-600">USDC</span>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-emerald-100 pt-3 text-xs font-semibold text-slate-600">
            <span className="font-mono text-[11px] text-slate-400">
              Circle Sepolia USDC: {contracts.usdc ? `${contracts.usdc.slice(0, 6)}...${contracts.usdc.slice(-4)}` : "N/A"}
            </span>
            <a
              href="https://faucet.circle.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900 hover:underline bg-emerald-100/60 px-2.5 py-1 rounded-lg transition-colors"
            >
              <span>Circle Faucet USDC</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* 3. Income / Financial Escrow Summary */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-lg font-black text-slate-800 flex items-center gap-2">
              <Layers className="h-5 w-5 text-brand-primary" />
              <span>Tổng quan Tài chính & Hợp đồng Escrow</span>
            </h3>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              {isTutor
                ? "Tổng hợp thu nhập đã nhận và số tiền học phí đang ký quỹ tạm giữ."
                : "Tổng hợp tiền học phí đã nạp cọc vào Hợp đồng thông minh Escrow."}
            </p>
          </div>
          <span className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200/80 shadow-2xs">
            {agreements.length} Hợp đồng Escrow
          </span>
        </div>

        {pendingProposedCount > 0 && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 flex items-start gap-3 text-xs">
            <Clock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-indigo-900">
                {isTutor
                  ? `Đang có ${pendingProposedCount} buổi học vừa hoàn tất đã mở đề xuất giải ngân on-chain (${totalPendingProposedAmount.toLocaleString("vi-VN")} USDC)`
                  : `Đang có ${pendingProposedCount} buổi học có đề xuất quyết toán on-chain đang đếm ngược`}
              </p>
              <p className="text-indigo-700 leading-relaxed">
                Thời hạn khiếu nại kéo dài 24 giờ kể từ khi đề xuất được ghi nhận trên blockchain. Sau thời hạn này, dịch vụ vận hành gửi yêu cầu quyết toán; USDC chỉ được ghi nhận đã chuyển khi giao dịch được xác nhận.
              </p>
              {formattedNextSettlementDeadline && (
                <p className="pt-1 text-indigo-950 leading-relaxed">
                  Mốc sớm nhất được phép quyết toán: <span className="font-black">{formattedNextSettlementDeadline}</span>. Đây là thời điểm hệ thống tự gửi giao dịch finalize, không phải thời điểm tiền đã chắc chắn về ví. Với hợp đồng đang chấm dứt, lệnh hoàn phần escrow chưa dùng chỉ được gửi sau khi mọi buổi trước cutoff đã finalize thành công.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isTutor ? (
            <>
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  Thu nhập đã chuyển ví
                </span>
                <p className="font-mono text-2xl font-black text-emerald-900">
                  {totalDisbursedAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-emerald-600">Đã về ví thành công</p>
              </div>

              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  Đang mở đề xuất on-chain
                </span>
                <p className="font-mono text-2xl font-black text-indigo-900">
                  {totalPendingProposedAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-indigo-600">
                  {pendingProposedCount > 0 ? `${pendingProposedCount} buổi chờ đếm ngược 24h` : "Không có buổi chờ"}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Tiền học viên còn trong Escrow
                </span>
                <p className="font-mono text-2xl font-black text-amber-900">
                  {escrowHoldingAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-amber-600">Chưa phải thu nhập của gia sư; còn tùy kết quả từng buổi</p>
              </div>

              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                  Tổng Hợp đồng Escrow
                </span>
                <p className="font-mono text-2xl font-black text-blue-900">
                  {agreements.length} Hợp đồng
                </p>
                <p className="text-[11px] font-bold text-blue-600">Lớp học có ký quỹ Smart Contract</p>
              </div>
            </>
          ) : (
            <>
              {/* Card 1: Tổng tiền cọc nạp vào */}
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                  Tổng tiền cọc nạp vào
                </span>
                <p className="font-mono text-2xl font-black text-blue-900">
                  {totalEscrowDeposited.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-blue-600">Được bảo vệ bởi Smart Contract</p>
              </div>

              {/* Card 2: Tiền cọc đang giữ trong Escrow */}
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Tiền cọc đang giữ trong Escrow
                </span>
                <p className="font-mono text-2xl font-black text-amber-900">
                  {escrowHoldingAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-amber-600">Tạm giữ cho các buổi học sắp tới</p>
              </div>

              {/* Card 3: Đã trừ thanh toán buổi học */}
              <div className="rounded-2xl border border-purple-200/80 bg-purple-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                  Đã thanh toán buổi học
                </span>
                <p className="font-mono text-2xl font-black text-purple-900">
                  {totalSettledPaidAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-purple-600">Đã trừ cọc chuyển Gia sư & Phí</p>
              </div>

              {/* Card 4: Đã hoàn trả về ví học viên */}
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  Hoàn theo từng buổi học
                </span>
                <p className="font-mono text-2xl font-black text-emerald-900">
                  {totalSessionRefundedAmount.toLocaleString("vi-VN")} USDC
                </p>
                <p className="text-[11px] font-bold text-emerald-600">Gia sư vắng, học viên vắng hoặc phán quyết khiếu nại</p>
              </div>

              <div className="col-span-full rounded-2xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-950">
                <strong>Hoàn cọc dư khi hủy hợp đồng/lớp: {totalTerminationRefundedAmount.toLocaleString("vi-VN")} USDC.</strong>
                <span className="ml-2">Tổng đã hoàn về ví: {totalRefundedAmount.toLocaleString("vi-VN")} USDC, gồm hoàn theo buổi và hoàn cọc dư.</span>
              </div>

              {/* Transparent Reconciliation Formula */}
              <div className="col-span-full rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-bold shrink-0">
                  <Calculator className="w-4 h-4 text-brand-primary shrink-0" />
                  <span>Đối soát dòng tiền minh bạch:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-xs">
                  <span className="px-2.5 py-1 rounded-xl bg-blue-100/90 text-blue-900 font-black border border-blue-200/70 shadow-2xs">
                    Tổng nạp {totalEscrowDeposited.toLocaleString("vi-VN")} USDC
                  </span>
                  <span className="text-slate-400 font-black text-sm">=</span>
                  <span className="px-2.5 py-1 rounded-xl bg-amber-100/90 text-amber-900 font-bold border border-amber-200/70 shadow-2xs">
                    Đang giữ {escrowHoldingAmount.toLocaleString("vi-VN")} USDC
                  </span>
                  <span className="text-slate-400 font-black text-sm">+</span>
                  <span className="px-2.5 py-1 rounded-xl bg-purple-100/90 text-purple-900 font-bold border border-purple-200/70 shadow-2xs">
                    Đã thanh toán {totalSettledPaidAmount.toLocaleString("vi-VN")} USDC
                  </span>
                  <span className="text-slate-400 font-black text-sm">+</span>
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-100/90 text-emerald-900 font-bold border border-emerald-200/70 shadow-2xs">
                    Hoàn buổi {totalSessionRefundedAmount.toLocaleString("vi-VN")} USDC
                  </span>
                  <span className="text-slate-400 font-black text-sm">+</span>
                  <span className="px-2.5 py-1 rounded-xl bg-rose-100/90 text-rose-900 font-bold border border-rose-200/70 shadow-2xs">
                    Hoàn cọc dư {totalTerminationRefundedAmount.toLocaleString("vi-VN")} USDC
                  </span>
                </div>
                {totalPendingRefundAmount > 0 && (
                  <p className="text-[11px] text-indigo-800">Dự tính hoàn theo buổi đang chờ: {totalPendingRefundAmount.toLocaleString("vi-VN")} USDC. Khoản này vẫn nằm trong “Đang giữ”, chưa cộng thêm vào tiền đã hoàn.</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <TerminationRefundTracker viewerRole={isTutor ? 'tutor' : 'student'} />

      {/* 4. Transaction Audit & Escrow History Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-lg font-black text-slate-800 flex items-center gap-2">
              <History className="h-5 w-5 text-brand-primary" />
              <span>Lịch sử Giao dịch & Nhật ký Escrow</span>
            </h3>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Danh sách ghi nhận nạp cọc, giải ngân buổi học và duyệt hợp đồng trên Blockchain.
            </p>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              onClick={() => setActiveTab("ALL")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === "ALL" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Tất cả
            </button>
            <button
              onClick={() => setActiveTab("FUND")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === "FUND" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Nạp cọc
            </button>
            <button
              onClick={() => setActiveTab("SETTLE")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === "SETTLE" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Giải ngân
            </button>
            <button
              onClick={() => setActiveTab("REFUND")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === "REFUND" ? "bg-white text-purple-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Hoàn cọc
            </button>
          </div>
        </div>

        {loadingAgreements ? (
          <div className="py-12 text-center text-xs font-bold text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-brand-primary" />
            <span>Đang tải lịch sử hợp đồng Escrow...</span>
          </div>
        ) : txLogs.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <History className="h-6 w-6" />
            </div>
            <p className="text-sm font-extrabold text-slate-700">Chưa có giao dịch Blockchain nào</p>
            <p className="text-xs font-medium text-slate-400 max-w-sm mx-auto">
              Khi học viên thực hiện nạp cọc học phí hoặc buổi học được xác nhận hoàn tất, lịch sử giao dịch sẽ tự động lưu lại ở đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-semibold">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="pb-3">Hợp đồng / Lớp học</th>
                  <th className="pb-3">Loại Giao dịch & Escrow</th>
                  <th className="pb-3">Số tiền</th>
                  <th className="pb-3">Thời gian</th>
                  <th className="pb-3 text-right">Chi tiết Tx Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {txLogs.filter((log) => activeTab === "ALL" || log.type === activeTab).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 pr-3">
                      <p className="font-bold text-slate-800 text-xs">Mã Hợp đồng #{String(item.agreementId).slice(0, 8)}</p>
                      <p className="text-[11px] text-slate-500 font-medium">Lớp: {item.className || "Chưa cập nhật tên lớp"}</p>
                      {item.distribution && <p className="text-[10px] text-slate-500 font-mono mt-1">{item.distribution}</p>}
                    </td>
                    <td className="py-3.5 pr-3">
                      {item.type === "FUND" && item.status === "CONFIRMED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-blue-700 border border-blue-200">
                          <CheckCircle2 className="h-3 w-3 text-blue-600" /> {item.actionName}
                        </span>
                      ) : item.type === "REFUND" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-700 border border-purple-200">
                          <RotateCcw className="h-3 w-3 text-purple-600" /> {item.actionName}
                        </span>
                      ) : item.type === "SETTLE" ? (
                        item.status === "PROPOSED" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-indigo-700 border border-indigo-200" title="Smart Contract đang đếm ngược 24h chờ khiếu nại trước khi chuyển ví">
                            <Clock className="h-3 w-3 text-indigo-600 animate-pulse" /> {item.actionName}
                          </span>
                        ) : item.status === "FINALIZE_PENDING" || item.status === "FAILED_RETRYABLE" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-blue-700 border border-blue-200" title="Đang thực hiện giao dịch giải ngân trên Blockchain">
                            <RefreshCw className="h-3 w-3 text-blue-600 animate-spin" /> {item.actionName}
                          </span>
                        ) : item.status === "DISPUTED" || item.status === "DISPUTE_OPENING" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-rose-700 border border-rose-200" title="Buổi học đang trong quá trình khiếu nại">
                            <ShieldAlert className="h-3 w-3 text-rose-600" /> {item.actionName}
                          </span>
                        ) : item.status === "REFUNDED" || (!isTutor && !item.isDeduction && item.amountUsdc > 0) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-700 border border-purple-200">
                            <CheckCircle2 className="h-3 w-3 text-purple-600" /> {item.actionName}
                          </span>
                        ) : item.isDeduction ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-800 border border-amber-200">
                            <CheckCircle2 className="h-3 w-3 text-amber-600" /> {item.actionName}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> {item.actionName}
                          </span>
                        )
                      ) : item.status === "FAILED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-black uppercase text-rose-700 border border-rose-200">
                          {item.actionName} · Thất bại
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-700 border border-slate-200">
                          {item.actionName} · {item.status}
                        </span>
                      )}
                    </td>
                    <td className={`py-3.5 pr-3 font-mono font-bold text-sm ${
                      item.amountUsdc == null ? "text-slate-400" :
                      item.isDeduction ? "text-amber-800" : "text-emerald-700"
                    }`}>
                      {item.amountUsdc == null ? "—" : `${item.isDeduction ? "-" : "+"}${(Number(item.amountUsdc) || 0).toLocaleString("vi-VN")} USDC`}
                    </td>
                    <td className="py-3.5 pr-3 text-slate-500 font-mono text-[11px]">
                      {item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "N/A"}
                    </td>
                    <td className="py-3.5 text-right font-mono">
                      {item.txHash ? (
                        <EtherscanLink
                          txHash={item.txHash}
                          chainId={chainId || DEFAULT_CHAIN_ID}
                          label={`${String(item.txHash).slice(0, 6)}...${String(item.txHash).slice(-4)}`}
                          className="text-blue-600 hover:text-blue-800 underline font-bold text-xs"
                        />
                      ) : (
                        <span className="text-slate-400 text-xs italic">Chưa phát sinh Tx</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </section>
  );
}

export default MyWalletView;

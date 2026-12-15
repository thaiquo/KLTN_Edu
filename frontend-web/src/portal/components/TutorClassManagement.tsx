import React, { useState, useEffect } from "react";
import { 
  GraduationCap, Plus, Calendar, Clock, DollarSign, Users, 
  Video, MapPin, AlertCircle, AlertTriangle, CheckCircle2, XCircle, Search, 
  ChevronRight, Trash2, Eye, FileText, Sparkles, Key, Lock, Settings2, Globe, EyeOff, Copy, Check, Info, Layers, RefreshCw,
  UploadCloud, BookOpen, Loader2, Share2
} from "lucide-react";
import { classApi } from "../../api/classes";
import { referenceApi } from "../../api/reference";
import { contractsApi } from "../../api/contractsApi";
import { terminationsApi, TerminationView } from "../../api/terminationsApi";
import { TerminationRequestModal, TerminationAgreementTarget } from "../../components/contract/TerminationRequestModal";
import { CreateClassWizard } from "./CreateClassWizard";
import { useFeedback } from "../../components/feedback/useFeedback";
import { useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { useTutorApplication } from "../../hooks/useTutorApplication";
import { useAuth } from "../../hooks/useAuth";
import { ClassroomMaterialsSection } from "../../components/classroom/ClassroomMaterialsSection";
import { ShareResourceDialog } from "../../components/sharing/ShareResourceDialog";
import { buildClassShareUrl } from "../../utils/shareLinks";

const terminationStatusLabel: Record<string, string> = {
  HOLD_PENDING: 'Đang đồng bộ tạm dừng',
  REQUESTED: 'Chờ xác minh',
  RECOMMENDED: 'Chờ Admin quyết định',
  APPROVED: 'Admin đã duyệt, đang xử lý hoàn cọc',
  RELEASE_PENDING: 'Đang khôi phục lịch',
};

const isActiveTerminationAgreement = (agreement: any) =>
  !agreement.legacyUnreconciled && agreement.status === 'ACTIVE';

interface ChapterItem {
  id?: number | string;
  title: string;
  description: string;
  expectedSessions: number;
  orderIndex?: number;
}

interface ClassRoomItem {
  id: number;
  publicShareId?: string;
  name: string;
  description: string;
  registration?: {
    subjectName: string;
    tuitionMin: number;
    tuitionMax: number;
  };
  level?: {
    name: string;
  };
  learningMode: "ONLINE" | "OFFLINE";
  meetingLink?: string;
  address?: string;
  provinceCode?: string;
  communeCode?: string;
  maxStudents: number;

  acceptedCount?: number;
  availableSlots?: number;

  pricePerSession: number;
  totalPrice: number;
  sessionsPerWeek: number;
  durationPerSessionMinutes: number;
  durationValue: number;
  durationUnit: "WEEK" | "MONTH";
  startDate: string;
  endDate: string;
  totalSessions: number;
  syllabusMode: "FORM" | "FILE" | "BOTH";
  syllabusFileUrl?: string;
  syllabusFileName?: string;
  syllabusFileSize?: number;
  joinMode?: "OPEN_REQUEST" | "INVITE_KEY";
  joinKey?: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "ACTIVE" | "PRIVATE" | "PUBLISHED" | "LOCKED" | "REJECTED" | "COMPLETED" | "CLOSED" | "CANCELLED";
  rejectReason?: string;
  schedules: Array<{ id: number; dayOfWeek: number; startTime: string; endTime: string }>;
  chapters: Array<{ id: number; title: string; description: string; expectedSessions: number; orderIndex: number }>;
  createdAt: string;
}

const VIETNAMESE_DAYS = [
  { value: 2, label: "T2" },
  { value: 3, label: "T3" },
  { value: 4, label: "T4" },
  { value: 5, label: "T5" },
  { value: 6, label: "T6" },
  { value: 7, label: "T7" },
  { value: 8, label: "CN" }
];

interface TutorClassManagementProps {
  onNavigate?: (page: string) => void;
}

export function TutorClassManagement({ onNavigate }: TutorClassManagementProps) {
  const feedback = useFeedback();
  const { authenticated } = useAuth();
  const [viewMode, setViewMode] = useState<"list" | "create">("list");
  const [classes, setClasses] = useState<ClassRoomItem[]>([]);
  const [shareClass, setShareClass] = useState<ClassRoomItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState("");

  // Unified Class Detail & Settings Modal State
  const [detailModalClass, setDetailModalClass] = useState<ClassRoomItem | null>(null);
  const [modalTab, setModalTab] = useState<"OVERVIEW" | "EDIT" | "SETTINGS" | "REQUESTS" | "MEMBERS" | "MATERIALS">("OVERVIEW");

  // Edit details form state
  const [editDescription, setEditDescription] = useState("");
  const [editMeetingLink, setEditMeetingLink] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editProvinceCode, setEditProvinceCode] = useState("");
  const [editCommuneCode, setEditCommuneCode] = useState("");
  const [provinces, setProvinces] = useState<Array<{code: string; name: string}>>([]);
  const [communes, setCommunes] = useState<Array<{code: string; name: string}>>([]);
  useEffect(() => {
    referenceApi.provinces().then((items: any) => setProvinces(Array.isArray(items) ? items : [])).catch(() => setProvinces([]));
  }, []);
  useEffect(() => {
    if (!editProvinceCode) { setCommunes([]); return; }
    referenceApi.communes(editProvinceCode).then((items: any) => setCommunes(Array.isArray(items) ? items : [])).catch(() => setCommunes([]));
  }, [editProvinceCode]);
  const [editSyllabusMode, setEditSyllabusMode] = useState<"FORM" | "FILE" | "BOTH">("FORM");
  const [editSyllabusFileUrl, setEditSyllabusFileUrl] = useState("");
  const [editChapters, setEditChapters] = useState<ChapterItem[]>([]);
  const [detailsSubmitting, setDetailsSubmitting] = useState(false);
  const [syllabusUploading, setSyllabusUploading] = useState(false);
  const [syllabusDownloading, setSyllabusDownloading] = useState(false);

  const handleUploadSyllabus = async (file: File) => {
    if (!detailModalClass) return;
    setSyllabusUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const updated = await classApi.uploadSyllabusFile(detailModalClass.id, formData);
      feedback.success("Đã tải lên file lộ trình (Syllabus) thành công!");
      setDetailModalClass(updated);
      setClasses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err: any) {
      feedback.error(err?.message || "Không thể tải file lộ trình lên.");
    } finally {
      setSyllabusUploading(false);
    }
  };

  const handleDownloadSyllabus = async () => {
    if (!detailModalClass) return;
    setSyllabusDownloading(true);
    try {
      const res = await classApi.getSyllabusDownloadUrl(detailModalClass.id);
      if (res && res.downloadUrl) {
        window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err: any) {
      feedback.error(err?.message || "Không thể lấy link tải file lộ trình.");
    } finally {
      setSyllabusDownloading(false);
    }
  };

  // Visibility / JoinMode settings state
  const [targetStatus, setTargetStatus] = useState<"PRIVATE" | "PUBLISHED">("PUBLISHED");
  const [targetJoinMode, setTargetJoinMode] = useState<"OPEN_REQUEST" | "INVITE_KEY">("OPEN_REQUEST");
  const [targetJoinKey, setTargetJoinKey] = useState<string>("");
  const [targetRatioPercent, setTargetRatioPercent] = useState<number>(150);
  const [visibilitySubmitting, setVisibilitySubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Enrollment Requests tab state
  const [enrollmentRequests, setEnrollmentRequests] = useState<any[]>([]);
  const [classAgreements, setClassAgreements] = useState<any[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);

  // Whole-class termination proposal state
  const [terminationCases, setTerminationCases] = useState<TerminationView[]>([]);
  const [selectedClassForTermination, setSelectedClassForTermination] = useState<ClassRoomItem | null>(null);
  const [isTerminationModalOpen, setIsTerminationModalOpen] = useState(false);

  const loadTerminations = async () => {
    try {
      const list = await terminationsApi.list();
      setTerminationCases(list || []);
    } catch (err) {
      console.error("Failed to load terminations", err);
    }
  };

  const loadRequestsForClass = async (classId: number) => {
    setRequestsLoading(true);
    try {
      const [reqData, agrData] = await Promise.all([
        classApi.getRequestsForClass(classId).catch(() => []),
        contractsApi.listAgreements({ size: 100 }).catch(() => null),
        loadTerminations().catch(() => null)
      ]);
      setEnrollmentRequests(reqData || []);
      const agrs = Array.isArray(agrData) ? agrData : agrData?.content || [];
      const forThisClass = agrs.filter((a: any) => Number(a.classroomId) === Number(classId));
      setClassAgreements(forThisClass);
    } catch (err: any) {
      console.error("Failed to load requests", err);
      setEnrollmentRequests([]);
      setClassAgreements([]);
    } finally {
      setRequestsLoading(false);
    }
  };

  const { data: tutorApp } = useTutorApplication();

  const loadClasses = async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
    }
    try {
      const [data] = await Promise.all([
        classApi.getMyClasses(),
        loadTerminations().catch(() => null)
      ]);
      const nextClasses = data || [];
      setClasses(nextClasses);
      setDetailModalClass(prev => {
        if (!prev) return prev;
        return nextClasses.find((item: ClassRoomItem) => item.id === prev.id) || prev;
      });
    } catch (err: any) {
      if (err?.status === 403 || err?.status === 401) {
        setClasses([]);
      } else {
        console.error("Failed to load classes", err);
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  };

  useRealtimeRefresh(
    ["CLASS_REVIEWED", "CLASS_MUTATED", "CLASS_STATUS_CHANGED", "CLASSROOM_STATUS_CHANGED", "CLASS_COMPLETED"],
    () => loadClasses(true)
  );

  useRealtimeRefresh(
    ["ENROLLMENT_REQUESTED", "ENROLLMENT_CANCELLED"],
    () => {
      loadClasses(true);

      if (detailModalClass) {
        loadRequestsForClass(detailModalClass.id);
      }
    }
  );

  useRealtimeRefresh(
    [
      "TERMINATION_UPDATED",
      "TERMINATION_COMPLETED",
      "TERMINATION_EVIDENCE_SUBMITTED",
      "TERMINATION_REQUESTED",
      "TERMINATION_APPROVED",
      "TERMINATION_REJECTED",
      "TERMINATION_PROCESSED"
    ],
    () => {
      loadClasses(true);
      loadTerminations();
      if (detailModalClass) {
        loadRequestsForClass(detailModalClass.id);
      }
    }
  );

  useEffect(() => {
    loadClasses(false);
    loadTerminations();
  }, []);

  const handleCreateClick = () => {
    if (tutorApp && tutorApp.status !== "APPROVED") {
      feedback.warning("Hồ sơ cá nhân và xác minh danh tính của bạn đang trong trạng thái " + (tutorApp.status === "PENDING" ? "chờ Ban quản trị duyệt" : "chưa được phê duyệt") + ". Bạn tạm thời chưa thể tạo lớp học mới.");
      return;
    }
    setViewMode("create");
  };

  const handleDeleteClass = async (classRoom: ClassRoomItem) => {
    const accepted = await feedback.confirm({
      title: "Xóa lớp học?",
      message: classRoom.status === "PENDING_APPROVAL"
        ? "Lớp đang chờ duyệt. Bạn có chắc muốn rút và xóa lớp này?"
        : "Bạn có chắc chắn muốn xóa lớp học này?",
      confirmText: "Xóa lớp",
      cancelText: "Hủy",
      variant: "destructive"
    });
    if (!accepted) return;
    try {
      await classApi.deleteClass(classRoom.id);
      await loadClasses();
      feedback.success("Đã xóa lớp học.");
    } catch (err: any) {
      feedback.error(err?.message || "Không thể xóa lớp học.");
    }
  };

  const handleShareClass = (cls: ClassRoomItem) => {
    if (cls.status !== "PUBLISHED") {
      feedback.warning("Chỉ có thể chia sẻ lớp học đang mở bán công khai.");
      return;
    }
    if (!cls.publicShareId) {
      feedback.error("Lớp học chưa có mã chia sẻ. Vui lòng khởi động lại learning-service để cập nhật dữ liệu.");
      return;
    }
    setShareClass(cls);
  };

  // Open Unified Detail Modal
  const openDetailModal = (cls: ClassRoomItem, initialTab: "OVERVIEW" | "EDIT" | "SETTINGS" | "REQUESTS" = "OVERVIEW") => {
    setDetailModalClass(cls);
    setModalTab(initialTab);
    loadRequestsForClass(cls.id);

    // Populate Edit details state
    setEditDescription(cls.description || "");
    setEditMeetingLink(cls.meetingLink || "");
    setEditAddress(cls.address || "");
    setEditProvinceCode(cls.provinceCode || "");
    setEditCommuneCode(cls.communeCode || "");
    setEditSyllabusMode(cls.syllabusMode || "FORM");
    setEditSyllabusFileUrl(cls.syllabusFileUrl || "");
    setEditChapters(cls.chapters && cls.chapters.length > 0 ? cls.chapters.map(ch => ({ ...ch })) : [
      { title: "Chương 1: Kiến thức nền tảng", description: "", expectedSessions: 2 }
    ]);

    // Populate Settings state (only PRIVATE or PUBLISHED can be chosen by tutor)
    const initialStatus = cls.status === "PUBLISHED" ? "PUBLISHED" : "PRIVATE";
    setTargetStatus(initialStatus as any);
    setTargetJoinMode(cls.joinMode || "OPEN_REQUEST");
    setTargetJoinKey(cls.joinKey || "");
    setTargetRatioPercent((cls as any).bufferPoolRatioPercent || 150);
  };

  // Generate Random Key
  const handleGenerateKey = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let key = "KEY";
    for (let i = 0; i < 4; i++) {
      key += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setTargetJoinKey(key);
  };

  // Copy Key to Clipboard
  const handleCopyKey = () => {
    if (!targetJoinKey) return;
    navigator.clipboard.writeText(targetJoinKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  // Submit Visibility Config
  const handleSaveVisibility = async () => {
    if (!detailModalClass) return;
    if (targetJoinMode === "INVITE_KEY" && !targetJoinKey.trim()) {
      feedback.warning("Vui lòng nhập Mã mời hoặc nhấn Tạo ngẫu nhiên.");
      return;
    }

    setVisibilitySubmitting(true);
    try {
      await classApi.updateVisibility(detailModalClass.id, {
        status: targetStatus,
        joinMode: targetJoinMode,
        joinKey: targetJoinMode === "INVITE_KEY" ? targetJoinKey.trim().toUpperCase() : null,
        bufferPoolRatioPercent: targetRatioPercent,
        maxPendingRequests: Math.ceil(detailModalClass.maxStudents * (targetRatioPercent / 100))
      });
      await loadClasses();
      setModalTab("OVERVIEW");
      // Update local modal instance
      setDetailModalClass(prev => prev ? {
        ...prev,
        status: targetStatus,
        joinMode: targetJoinMode,
        joinKey: targetJoinMode === "INVITE_KEY" ? targetJoinKey.trim().toUpperCase() : undefined,
        maxPendingRequests: Math.ceil(detailModalClass.maxStudents * (targetRatioPercent / 100)),
        bufferPoolRatioPercent: targetRatioPercent
      } as any : null);
      feedback.success("Cài đặt mở bán đã được cập nhật.");
    } catch (err: any) {
      feedback.error(err?.message || "Không thể cập nhật trạng thái mở bán.");
    } finally {
      setVisibilitySubmitting(false);
    }
  };

  // Submit Details Edit
  const handleSaveDetails = async () => {
    if (!detailModalClass) return;
    if (!editDescription.trim()) {
      feedback.warning("Mô tả chi tiết không được để trống.");
      return;
    }
    if (detailModalClass.learningMode === "OFFLINE" && !editProvinceCode) {
      feedback.warning("Chọn tỉnh/thành để lớp có thể được tìm đúng khu vực.");
      return;
    }

    setDetailsSubmitting(true);
    try {
      await classApi.updateClassDetails(detailModalClass.id, {
        description: editDescription.trim(),
        meetingLink: editMeetingLink.trim(),
        address: editAddress.trim(),
        provinceCode: detailModalClass.learningMode === "OFFLINE" ? editProvinceCode : null,
        communeCode: detailModalClass.learningMode === "OFFLINE" ? (editCommuneCode || null) : null,
        syllabusMode: editSyllabusMode,
        syllabusFileUrl: editSyllabusFileUrl.trim(),
        chapters: editChapters.map((ch, i) => ({
          title: ch.title.trim(),
          description: ch.description ? ch.description.trim() : "",
          expectedSessions: Number(ch.expectedSessions),
          orderIndex: i + 1
        }))
      });
      await loadClasses();
      setModalTab("OVERVIEW");
      // Update local modal instance
      setDetailModalClass(prev => prev ? {
        ...prev,
        description: editDescription.trim(),
        meetingLink: editMeetingLink.trim(),
        address: editAddress.trim(),
        provinceCode: detailModalClass.learningMode === "OFFLINE" ? editProvinceCode : undefined,
        communeCode: detailModalClass.learningMode === "OFFLINE" ? editCommuneCode : undefined,
        syllabusMode: editSyllabusMode,
        syllabusFileUrl: editSyllabusFileUrl.trim(),
        chapters: editChapters.map((ch, i) => ({
          id: ch.id ? Number(ch.id) : i + 1,
          title: ch.title.trim(),
          description: ch.description ? ch.description.trim() : "",
          expectedSessions: Number(ch.expectedSessions),
          orderIndex: i + 1
        }))
      } : null);
      feedback.success("Thông tin mô tả và lộ trình đã được cập nhật.");
    } catch (err: any) {
      feedback.error(err?.message || "Không thể cập nhật thông tin mô tả/lộ trình.");
    } finally {
      setDetailsSubmitting(false);
    }
  };

  // Filtered classes
  const filteredClasses = classes.filter(c => {
    if (activeFilter !== "ALL" && c.status !== activeFilter) return false;
    if (searchKeyword.trim()) {
      const q = searchKeyword.toLowerCase();
      const matchName = c.name.toLowerCase().includes(q);
      const matchSubject = c.registration?.subjectName?.toLowerCase().includes(q);
      const matchLevel = c.level?.name?.toLowerCase().includes(q);
      return matchName || matchSubject || matchLevel;
    }
    return true;
  });

  // Statistics
  const stats = {
    total: classes.length,
    published: classes.filter(c => c.status === "PUBLISHED").length,
    privateCount: classes.filter(c => c.status === "PRIVATE").length,
    pending: classes.filter(c => c.status === "PENDING_APPROVAL").length,
    locked: classes.filter(c => c.status === "LOCKED").length,
    completed: classes.filter(c => c.status === "COMPLETED").length,
    closed: classes.filter(c => c.status === "CLOSED").length,
    cancelled: classes.filter(c => c.status === "CANCELLED").length,
    rejected: classes.filter(c => c.status === "REJECTED").length
  };

  if (viewMode === "create") {
    return (
      <CreateClassWizard 
        onBack={() => setViewMode("list")} 
        onSuccess={() => {
          setViewMode("list");
          loadClasses();
          feedback.success("Lớp học đã được tạo và gửi duyệt.");
        }} 
      />
    );
  }

  const renderStatusBadge = (status: string, joinMode?: string, joinKey?: string, activeTermCase?: TerminationView) => {
    switch (status) {
      case "PUBLISHED":
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <Globe className="w-3 h-3 text-emerald-600" /> Đang Mở Bán
            </span>
            {joinMode === "INVITE_KEY" ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-50 text-sky-800 border border-sky-200 flex items-center gap-1">
                <Key className="w-3 h-3 text-sky-600" /> Key: {joinKey || "MATH20A"}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-100 text-slate-600 border border-slate-200">
                Tự do đăng ký
              </span>
            )}
          </div>
        );
      case "PRIVATE":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-300 flex items-center gap-1">
            <EyeOff className="w-3 h-3 text-slate-500" /> Chưa mở bán (PRIVATE)
          </span>
        );
      case "LOCKED":
        if (activeTermCase?.request.status === "APPROVED") {
          return (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
              <Lock className="w-3 h-3 text-rose-600" /> Đã Khóa Để Thanh Lý
            </span>
          );
        }
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
            <Lock className="w-3 h-3 text-purple-600" /> Đã Khóa Lớp (Tự động)
          </span>
        );
      case "CLOSED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-zinc-100 text-zinc-600 border border-zinc-300 flex items-center gap-1">
            <XCircle className="w-3 h-3 text-zinc-500" /> Đã Đóng Lớp (Tự động)
          </span>
        );
      case "COMPLETED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đã Hoàn Thành
          </span>
        );
      case "CANCELLED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
            <XCircle className="w-3 h-3 text-rose-600" /> Đã Hủy Lớp
          </span>
        );
      case "PENDING_APPROVAL":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-600" /> Chờ Staff duyệt
          </span>
        );
      case "REJECTED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-rose-600" /> Bị từ chối
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="max-w-6xl mx-auto pb-16 space-y-6">
      {/* Top Banner Card */}
      <div className="bg-white border border-brand-border/30 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center flex-shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display font-black text-xl text-brand-text">Quản lý Lớp học của tôi</h2>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              Bấm vào <strong>"Xem chi tiết & Cài đặt"</strong> để xem đầy đủ thông tin, chỉnh sửa mô tả/lộ trình hoặc chuyển đổi giữa <strong>PRIVATE</strong> và <strong>PUBLISHED</strong>.
            </p>
          </div>
        </div>

        <button
          onClick={handleCreateClick}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-brand-primary text-white font-black text-xs hover:bg-brand-primary/90 transition-all shadow-md shadow-brand-primary/20 flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo Lớp Học Mới</span>
        </button>
      </div>

      {/* Pending Re-Approval Warning Banner */}
      {tutorApp?.status === "PENDING" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900 flex items-start gap-3 shadow-xs">
          <span className="text-xl">⏳</span>
          <div className="text-xs leading-5">
            <p className="font-extrabold text-sm text-amber-950">Hồ sơ cá nhân & xác minh của bạn đang chờ Ban quản trị xét duyệt</p>
            <p className="mt-0.5 font-semibold text-amber-800">
              Bạn tạm thời không thể tạo thêm lớp học mới lúc này. Tất cả các lớp học hiện tại đã tạo của bạn vẫn hoạt động, tuyển sinh và giảng dạy bình thường.
            </p>
          </div>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-black text-xs">
            {stats.total}
          </div>
          <div>
            <span className="text-[9px] font-bold text-slate-400 uppercase">Tổng số lớp</span>
            <span className="text-xs font-black text-slate-800 block">Tất cả</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-black text-xs">
            {stats.published}
          </div>
          <div>
            <span className="text-[9px] font-bold text-emerald-600 uppercase">Mở bán</span>
            <span className="text-xs font-black text-slate-800 block">PUBLISHED</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-black text-xs">
            {stats.privateCount}
          </div>
          <div>
            <span className="text-[9px] font-bold text-slate-500 uppercase">Tạm ngưng</span>
            <span className="text-xs font-black text-slate-800 block">PRIVATE</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-black text-xs">
            {stats.locked}
          </div>
          <div>
            <span className="text-[9px] font-bold text-purple-600 uppercase">Khóa lớp</span>
            <span className="text-xs font-black text-slate-800 block">LOCKED</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-black text-xs">
            {stats.pending}
          </div>
          <div>
            <span className="text-[9px] font-bold text-amber-500 uppercase">Chờ duyệt</span>
            <span className="text-xs font-black text-slate-800 block">Staff</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-brand-border/30 shadow-sm flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center font-black text-xs">
            {stats.rejected}
          </div>
          <div>
            <span className="text-[9px] font-bold text-rose-500 uppercase">Bị từ chối</span>
            <span className="text-xs font-black text-slate-800 block">REJECTED</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-brand-border/30 rounded-2xl p-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {[
            { id: "ALL", label: "Tất cả" },
            { id: "PUBLISHED", label: `Đang mở bán (${stats.published})` },
            { id: "PRIVATE", label: `Tạm ngưng (${stats.privateCount})` },
            { id: "LOCKED", label: `Đã khóa (${stats.locked})` },
            { id: "COMPLETED", label: `Hoàn thành (${stats.completed})` },
            { id: "CLOSED", label: `Đã đóng (${stats.closed})` },
            { id: "CANCELLED", label: `Đã hủy (${stats.cancelled})` },
            { id: "PENDING_APPROVAL", label: `Chờ duyệt (${stats.pending})` },
            { id: "REJECTED", label: `Từ chối (${stats.rejected})` }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                activeFilter === tab.id
                  ? "bg-brand-primary text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="Tìm theo tên lớp, môn..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {/* Class List Grid */}
      {loading ? (
        <div className="bg-white border border-brand-border/30 rounded-3xl p-12 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-xs font-bold text-slate-500">Đang tải danh sách lớp học...</p>
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="bg-white border border-brand-border/30 rounded-3xl p-12 text-center space-y-4">
          <GraduationCap className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="font-display font-black text-base text-slate-800">Không tìm thấy lớp học nào</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {classes.length === 0 
              ? "Bạn chưa tạo lớp học nào. Hãy nhấn 'Tạo Lớp Học Mới' để mở khóa học đầu tiên!"
              : "Không có lớp học nào khớp với bộ lọc hiện tại."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClasses.map(cls => (
            <div 
              key={cls.id} 
              className="bg-white border border-brand-border/30 rounded-3xl p-6 shadow-sm hover:border-brand-primary/50 hover:shadow-md transition-all flex flex-col justify-between gap-4 cursor-pointer group"
              onClick={() => openDetailModal(cls, "OVERVIEW")}
            >
              <div className="space-y-3">
                {/* Subject & Status Header */}
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-brand-primary/10 text-brand-primary text-[11px] font-black uppercase tracking-wider">
                    {cls.registration?.subjectName || "Môn học"} &bull; {cls.level?.name || "Cấp độ"}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {(() => {
                      const activeCase = terminationCases.find(
                        t => t.request.classroomId === cls.id && t.request.wholeClass && !["REJECTED", "COMPLETED"].includes(t.request.status)
                      );
                      const completedCase = terminationCases.find(
                        t => t.request.classroomId === cls.id && t.request.wholeClass && t.request.status === "COMPLETED"
                      );
                      if (activeCase) {
                        if (activeCase.request.status === "APPROVED") {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-300 flex items-center gap-1 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-rose-600 shrink-0" /> Admin đã duyệt hủy (Đang hoàn cọc)
                            </span>
                          );
                        }
                        if (activeCase.request.status === "RECOMMENDED") {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-300 flex items-center gap-1 shadow-2xs">
                              <Clock className="w-3 h-3 text-indigo-600 shrink-0" /> Trạng thái xử lý cũ · Chờ Admin duyệt
                            </span>
                          );
                        }
                        return (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-2xs animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" /> Chờ duyệt hủy lớp
                          </span>
                        );
                      }
                      if (cls.status === "CANCELLED" && completedCase) {
                        return (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 className="w-3 h-3 text-rose-600 shrink-0" /> Đã thanh lý hoàn tất
                          </span>
                        );
                      }
                      return null;
                    })()}
                    {renderStatusBadge(
                      cls.status,
                      cls.joinMode,
                      cls.joinKey,
                      terminationCases.find(t => t.request.classroomId === cls.id && t.request.wholeClass && !["REJECTED", "COMPLETED"].includes(t.request.status))
                    )}
                  </div>
                </div>

                {/* Class Title */}
                <div>
                  <h3 className="font-display font-black text-base text-slate-900 group-hover:text-brand-primary transition-colors line-clamp-1">
                    {cls.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium line-clamp-2 mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{cls.description}</p>
                </div>

                {/* Reject Reason Banner if any */}
                {cls.status === "REJECTED" && cls.rejectReason && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                    <strong>Lý do từ chối:</strong> {cls.rejectReason}
                  </div>
                )}

                {/* Details Grid */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-2 text-slate-600">
                    {cls.learningMode === "ONLINE" ? (
                      <Video className="w-4 h-4 text-brand-primary flex-shrink-0" />
                    ) : (
                      <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    )}
                    <span className="font-bold truncate">
                      {cls.learningMode === "ONLINE" ? (cls.meetingLink ? "Online (Đã tạo Link)" : "Online") : (cls.address || "Offline")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-600">
                    <Users className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span className="font-bold">Tối đa {cls.maxStudents} học viên</span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-600">
                    <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span className="font-bold">{cls.sessionsPerWeek} buổi/tuần &bull; {cls.durationPerSessionMinutes}p</span>
                  </div>

                  <div className="flex items-center gap-2 text-brand-primary font-black">
                    <DollarSign className="w-4 h-4 flex-shrink-0" />
                    <span>{cls.pricePerSession.toLocaleString("vi-VN")} đ / buổi</span>
                  </div>
                </div>

                {/* Schedule Days Badges */}
                <div className="flex items-center gap-1.5 flex-wrap pt-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Lịch học:</span>
                  {cls.schedules.map(s => {
                    const dayLabel = VIETNAMESE_DAYS.find(d => d.value === Number(s.dayOfWeek))?.label || (Number(s.dayOfWeek) === 8 || Number(s.dayOfWeek) === 1 ? "CN" : `T${s.dayOfWeek}`);
                    return (
                      <span key={s.id} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200">
                        {dayLabel} ({s.startTime} - {s.endTime})
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Card Footer Actions */}
              <div 
                className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-slate-400 font-semibold text-[11px]">
                  Tổng {cls.totalSessions} buổi &bull; {cls.totalPrice?.toLocaleString("vi-VN")} đ
                </span>

                <div className="flex items-center gap-2">
                  {/* Share button for PUBLISHED class */}
                  {cls.status === "PUBLISHED" && (
                    <button
                      type="button"
                      onClick={() => handleShareClass(cls)}
                      className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition-all flex items-center gap-1.5 text-xs font-bold shadow-2xs cursor-pointer"
                      title="Sao chép liên kết lớp học để gửi cho học viên"
                    >
                      <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Chia sẻ</span>
                    </button>
                  )}

                  {/* Primary Unified Action: Xem chi tiết & Cài đặt */}
                  <button
                    onClick={() => openDetailModal(cls, "OVERVIEW")}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-bold hover:bg-slate-100 hover:border-slate-300 transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Xem chi tiết, chỉnh sửa & cài đặt"
                  >
                    <Eye className="w-3.5 h-3.5 text-brand-primary" />
                    <span>Xem chi tiết & Cài đặt</span>
                  </button>

                  {/* Direct Publish shortcut */}
                  {(cls.status === "PRIVATE" || cls.status === "PUBLISHED") && (
                    <button
                      onClick={() => openDetailModal(cls, "SETTINGS")}
                      className="px-3 py-1.5 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary/90 transition-all flex items-center gap-1 shadow-sm"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>{cls.status === "PUBLISHED" ? "Cấu hình" : "Mở bán (Publish)"}</span>
                    </button>
                  )}

                  {(cls.status === "DRAFT" || cls.status === "REJECTED" || cls.status === "PENDING_APPROVAL") && (
                    <button
                      onClick={() => handleDeleteClass(cls)}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                      title="Xóa lớp"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* UNIFIED MODAL: XEM CHI TIẾT, CHỈNH SỬA MÔ TẢ & CÀI ĐẶT MỞ BÁN */}
      {/* ------------------------------------------------------------- */}
      {detailModalClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-black text-lg text-slate-900">
                    {detailModalClass.name}
                  </h3>
                  {renderStatusBadge(detailModalClass.status, detailModalClass.joinMode, detailModalClass.joinKey)}
                </div>
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  Môn: <strong className="text-brand-primary">{detailModalClass.registration?.subjectName}</strong> &bull; Cấp độ: <strong>{detailModalClass.level?.name}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {detailModalClass.status === "PUBLISHED" && (
                  <button
                    type="button"
                    onClick={() => handleShareClass(detailModalClass)}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                    title="Sao chép liên kết lớp học để gửi cho học viên"
                  >
                    <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Chia sẻ lớp</span>
                  </button>
                )}
                <button
                  onClick={() => setDetailModalClass(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setModalTab("OVERVIEW")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  modalTab === "OVERVIEW"
                    ? "bg-brand-primary text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>👁️ 1. Tổng quan & Chi tiết</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalTab("REQUESTS");
                  loadRequestsForClass(detailModalClass.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  modalTab === "REQUESTS"
                    ? "bg-brand-primary text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>📋 2. Yêu cầu tham gia lớp</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalTab("MEMBERS");
                  loadRequestsForClass(detailModalClass.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  modalTab === "MEMBERS"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Users className="w-3.5 h-3.5 text-emerald-500" />
                <span>👥 3. Thành viên lớp học</span>
              </button>

              <button
                type="button"
                onClick={() => setModalTab("MATERIALS")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  modalTab === "MATERIALS"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>📚 4. Tài liệu môn học</span>
              </button>

              {(detailModalClass.status === "PRIVATE" || detailModalClass.status === "PUBLISHED" || detailModalClass.status === "PENDING_APPROVAL") && (
                <button
                  type="button"
                  disabled={["CANCELLED", "CLOSED"].includes(detailModalClass.status)} onClick={() => setModalTab("EDIT")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    modalTab === "EDIT"
                      ? "bg-brand-primary text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>✏️ 4. Chỉnh sửa mô tả</span>
                </button>
              )}

              {(detailModalClass.status === "PRIVATE" || detailModalClass.status === "PUBLISHED") && (
                <button
                  type="button"
                  onClick={() => setModalTab("SETTINGS")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    modalTab === "SETTINGS"
                      ? "bg-brand-primary text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>⚙️ 5. Cài đặt Mở bán</span>
                </button>
              )}
            </div>

            {/* ========================================================= */}
            {/* TAB 1: OVERVIEW & DETAILS VIEW                            */}
            {/* ========================================================= */}
            {modalTab === "OVERVIEW" && (
              <div className="space-y-4 text-xs">
                {/* Published Share Link Box */}
                {detailModalClass.status === "PUBLISHED" && (
                  <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-indigo-600" />
                          Lớp đang mở bán công khai
                        </span>
                        {detailModalClass.joinMode === "INVITE_KEY" && detailModalClass.joinKey && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Mã mời: {detailModalClass.joinKey}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-indigo-700 font-medium">
                        Bạn có thể sao chép liên kết lớp học này gửi qua tin nhắn cho học viên để các bạn vào xem và đăng ký.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleShareClass(detailModalClass)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{detailModalClass.joinMode === "INVITE_KEY" && detailModalClass.joinKey ? "Sao chép link & mã" : "Sao chép liên kết"}</span>
                    </button>
                  </div>
                )}
                {/* Pending Termination Banner if any */}
                {(() => {
                  const currentPendingTerm = terminationCases.find(
                    t => t.request.classroomId === detailModalClass.id && t.request.wholeClass && !["REJECTED", "COMPLETED"].includes(t.request.status)
                  );
                  if (currentPendingTerm) {
                    return (
                      <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-300 rounded-2xl text-amber-950 space-y-2.5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs flex items-center gap-1.5 text-amber-900 uppercase tracking-wide">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            {currentPendingTerm.request.status === 'APPROVED'
                              ? 'ADMIN ĐÃ DUYỆT HỦY LỚP - ĐANG QUYẾT TOÁN TỪNG HỢP ĐỒNG'
                              : 'ĐANG CÓ ĐỀ XUẤT DỪNG GIẢNG DẠY & HỦY LỚP (CHỜ BAN QUẢN TRỊ DUYỆT)'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-200 text-amber-900 border border-amber-400">
                            {terminationStatusLabel[currentPendingTerm.request.status] || currentPendingTerm.request.status}
                          </span>
                        </div>
                        <div className="text-xs text-amber-900 space-y-1">
                          <p>
                            <strong>Lý do gia sư đưa ra:</strong> {currentPendingTerm.request.reason}
                          </p>
                          <div className="text-[11px] text-amber-800 flex flex-wrap items-center gap-3 pt-1 border-t border-amber-200/80 font-medium">
                            <span>Ngày gửi: {new Date(currentPendingTerm.request.createdAt).toLocaleString("vi-VN")}</span>
                            {currentPendingTerm.request.signerWallet && (
                              <span>&bull; Ví ký xác thực MetaMask: <strong className="font-mono text-amber-950">{currentPendingTerm.request.signerWallet.slice(0, 6)}...{currentPendingTerm.request.signerWallet.slice(-4)}</strong></span>
                            )}
                          </div>
                        </div>
                        <div className="p-2.5 bg-white/85 rounded-xl border border-amber-200 text-[11px] text-amber-900 leading-relaxed font-medium">
                          <strong>Trạng thái vận hành:</strong>{' '}
                          {currentPendingTerm.request.status === 'HOLD_PENDING'
                            ? 'Hệ thống đang đồng bộ tạm dừng lịch với Learning và sẽ tự động thử lại nếu dịch vụ tạm gián đoạn.'
                            : currentPendingTerm.request.status === 'APPROVED'
                            ? 'Admin đã duyệt. Lớp đang LOCKED, không nhận thêm học viên và các buổi sau cutoff đã dừng. Mỗi hợp đồng được settlement/refund riêng; lớp chỉ chuyển CANCELLED sau item cuối cùng.'
                            : 'Lịch tương lai của lớp đang được tạm dừng theo cutoff. Chưa có giao dịch hoàn tiền; sau khi Admin trực tiếp xem xét và phê duyệt, Escrow V1 sẽ xử lý từng hợp đồng và hoàn số dư chưa sử dụng về ví tương ứng.'}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Status Notice */}
                {detailModalClass.status === "PRIVATE" && (
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-2xl text-sky-900 space-y-1">
                    <span className="font-black text-xs flex items-center gap-1.5 text-sky-800">
                      <Info className="w-4 h-4 text-sky-600 shrink-0" />
                      Lớp ở trạng thái PRIVATE (Chưa mở bán)
                    </span>
                    <p className="text-[11px] font-semibold text-sky-700">
                      Lớp đã được Admin/Staff duyệt thành công! Bạn hãy kiểm tra lại thông tin, chỉnh sửa Mô tả/Lộ trình hoặc chuyển sang tab <strong>"Cài đặt Mở bán"</strong> để Publish công khai.
                    </p>
                  </div>
                )}

                {detailModalClass.status === "LOCKED" && (() => {
                  const isApprovedTermination = terminationCases.some(
                    t => t.request.classroomId === detailModalClass.id && t.request.wholeClass && t.request.status === "APPROVED"
                  );
                  return (
                    <div className={`p-3 rounded-2xl space-y-1 ${
                      isApprovedTermination
                        ? "bg-rose-50 border border-rose-200 text-rose-900"
                        : "bg-purple-50 border border-purple-200 text-purple-900"
                    }`}>
                      <span className={`font-black text-xs flex items-center gap-1.5 ${
                        isApprovedTermination ? "text-rose-800" : "text-purple-800"
                      }`}>
                        <Lock className={`w-4 h-4 shrink-0 ${isApprovedTermination ? "text-rose-600" : "text-purple-600"}`} />
                        {isApprovedTermination
                          ? "Lớp đã khóa để thanh lý hợp đồng (Quyết định của Admin)"
                          : "Lớp đã Khóa (LOCKED - Hệ thống tự động)"}
                      </span>
                      <p className={`text-[11px] font-semibold ${isApprovedTermination ? "text-rose-700" : "text-purple-700"}`}>
                        {isApprovedTermination
                          ? "Admin đã phê duyệt dừng lớp học. Hệ thống đang tiến hành đối soát số buổi đã học và hoàn tiền cọc còn lại cho học viên qua Smart Contract. Lớp không thể mở bán hoặc nhận thêm học viên."
                          : `Lớp học đã tự động khóa không nhận thêm đăng ký do đã đủ sĩ số tối đa (${detailModalClass.maxStudents} học viên) hoặc đã đến ngày bắt đầu (${detailModalClass.startDate}).`}
                      </p>
                    </div>
                  );
                })()}

                {detailModalClass.status === "CANCELLED" && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-900 space-y-1">
                    <span className="font-black text-xs flex items-center gap-1.5 text-rose-800">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      Lớp đã hủy và hoàn tất thanh lý
                    </span>
                    <p className="text-[11px] font-semibold text-rose-700">
                      Toàn bộ hợp đồng trong lớp đã hoàn tất quy trình thanh lý. Lớp không thể mở lại bởi Gia sư.
                    </p>
                  </div>
                )}

                {detailModalClass.status === "COMPLETED" && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 space-y-1">
                    <span className="font-black text-xs flex items-center gap-1.5 text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      Khóa học đã hoàn thành
                    </span>
                    <p className="text-[11px] font-semibold text-emerald-700">
                      Tất cả buổi học đã hoàn tất. Lịch dạy định kỳ đã được giải phóng; lịch sử lớp và điểm danh vẫn được lưu để tra cứu.
                    </p>
                  </div>
                )}

                {detailModalClass.status === "CLOSED" && (
                  <div className="p-3 bg-zinc-100 border border-zinc-300 rounded-2xl text-zinc-800 space-y-1">
                    <span className="font-black text-xs flex items-center gap-1.5 text-zinc-700">
                      <XCircle className="w-4 h-4 text-zinc-500 shrink-0" />
                      Lớp đã Đóng (CLOSED - Hệ thống tự động)
                    </span>
                    <p className="text-[11px] font-semibold text-zinc-600">
                      Lớp học đã tự động đóng tuyển sinh do đến ngày bắt đầu ({detailModalClass.startDate}) mà không có học viên nào đăng ký (0 học viên).
                    </p>
                  </div>
                )}

                {/* Reject Reason Banner if any */}
                {detailModalClass.status === "REJECTED" && detailModalClass.rejectReason && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700">
                    <strong>Lý do từ chối duyệt:</strong> {detailModalClass.rejectReason}
                  </div>
                )}

                {/* Grid Summary of Approved Specifications */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-slate-500" /> Thông số cốt lõi đã qua kiểm duyệt:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-slate-700 font-medium">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Học phí / buổi</span>
                      <strong className="text-brand-primary text-sm font-black">{detailModalClass.pricePerSession?.toLocaleString("vi-VN")} đ</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Tổng số buổi / Khóa</span>
                      <strong className="text-slate-900 font-bold">{detailModalClass.totalSessions} buổi ({detailModalClass.totalPrice?.toLocaleString("vi-VN")} đ)</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Sĩ số & Chỗ trống</span>
                      <strong className="text-emerald-700 font-bold">
                        {detailModalClass.acceptedCount != null ? detailModalClass.acceptedCount : 0} / {detailModalClass.maxStudents} HV
                        <span className="text-[11px] text-slate-500 font-semibold ml-1">
                          (Còn {detailModalClass.availableSlots != null ? detailModalClass.availableSlots : Math.max(0, detailModalClass.maxStudents - (detailModalClass.acceptedCount || 0))} chỗ)
                        </span>
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Tần suất & Thời lượng</span>
                      <strong className="text-slate-900 font-bold">{detailModalClass.sessionsPerWeek} buổi/tuần ({detailModalClass.durationPerSessionMinutes} phút)</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Hình thức học</span>
                      <strong className="text-slate-900 font-bold">{detailModalClass.learningMode === "ONLINE" ? "Học Online" : "Học Offline"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Thời gian khóa</span>
                      <strong className="text-slate-900 font-bold">{detailModalClass.startDate} ➔ {detailModalClass.endDate}</strong>
                    </div>
                  </div>
                </div>

                {/* Schedules */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Lịch học cố định trong tuần:
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {detailModalClass.schedules.map(s => {
                      const dayLabel = VIETNAMESE_DAYS.find(d => d.value === Number(s.dayOfWeek))?.label || (Number(s.dayOfWeek) === 8 || Number(s.dayOfWeek) === 1 ? "CN" : `T${s.dayOfWeek}`);
                      return (
                        <span key={s.id} className="px-3 py-1 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 shadow-2xs">
                          {dayLabel}: {s.startTime} - {s.endTime}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Mô tả chi tiết lớp học:
                  </label>
                  <p className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 leading-relaxed font-medium whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {detailModalClass.description || "Chưa có mô tả chi tiết."}
                  </p>
                </div>

                {/* Meeting Link or Address */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {detailModalClass.learningMode === "ONLINE" ? "Link phòng học Online:" : "Địa điểm học Offline:"}
                  </label>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800">
                    {detailModalClass.learningMode === "ONLINE" ? (
                      detailModalClass.meetingLink && !["COMPLETED", "CANCELLED", "CLOSED"].includes(detailModalClass.status) ? (
                        <a href={detailModalClass.meetingLink} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline flex items-center gap-1">
                          <Video className="w-3.5 h-3.5" /> {detailModalClass.meetingLink}
                        </a>
                      ) : <span className="text-slate-400 italic">Chưa điền link phòng học (Google Meet/Zoom)</span>
                    ) : (
                      detailModalClass.address || <span className="text-slate-400 italic">Chưa điền địa chỉ học Offline</span>
                    )}
                  </div>
                </div>

                {/* Syllabus Chapters */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Lộ trình giảng dạy ({detailModalClass.chapters?.length || 0} chương):
                  </label>
                  {detailModalClass.chapters && detailModalClass.chapters.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {detailModalClass.chapters.map((ch, i) => (
                        <div key={ch.id || i} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
                          <div className="flex items-center justify-between font-bold text-slate-900">
                            <span>{ch.title}</span>
                            <span className="text-[11px] text-slate-500 font-semibold">{ch.expectedSessions} buổi</span>
                          </div>
                          {ch.description && <p className="text-[11px] text-slate-600 font-medium">{ch.description}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-400 italic text-[11px]">Chưa nhập chương trình dạy.</p>
                  )}
                </div>

                {detailModalClass.syllabusFileName && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="text-xs font-bold text-indigo-950 truncate">
                        File lộ trình: {detailModalClass.syllabusFileName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSyllabus}
                      disabled={syllabusDownloading}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition flex items-center gap-1 shrink-0"
                    >
                      {syllabusDownloading ? <Loader2 className="w-3 h-3 animate-spin" /> : <UploadCloud className="w-3 h-3 rotate-180" />}
                      Tải file
                    </button>
                  </div>
                )}

                {/* Proposal to terminate / cancel whole class if agreements exist */}
                {(() => {
                  const currentPendingTerm = terminationCases.find(
                    t => t.request.classroomId === detailModalClass.id && t.request.wholeClass && !["REJECTED", "COMPLETED"].includes(t.request.status)
                  );
                  const activeAgreements = classAgreements.filter(isActiveTerminationAgreement);
                  if (!currentPendingTerm && activeAgreements.length > 0 && !["COMPLETED", "CANCELLED", "CLOSED"].includes(detailModalClass.status)) {
                    return (
                      <div className="p-4 bg-gradient-to-br from-rose-50/80 via-white to-amber-50/50 border border-rose-200 rounded-2xl space-y-3 pt-3">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className="space-y-1 max-w-lg">
                            <span className="text-xs font-black uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                              Đề xuất dừng giảng dạy & Hủy lớp học
                            </span>
                            <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                              Nếu không thể tiếp tục giảng dạy, bạn gửi một đề xuất áp dụng cho toàn bộ <strong>{activeAgreements.length} hợp đồng đang hoạt động</strong>. Lịch tương lai của lớp sẽ tạm dừng để Ban quản trị xác minh; chỉ sau khi Admin phê duyệt hệ thống mới thanh lý từng hợp đồng và hoàn số dư chưa sử dụng.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClassForTermination(detailModalClass);
                              setIsTerminationModalOpen(true);
                            }}
                            className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 shadow-md shadow-rose-600/20 cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Đề xuất dừng dạy / Hủy lớp</span>
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Modal Footer Quick Navigation */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setDetailModalClass(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50"
                  >
                    Đóng
                  </button>
                  <div className="flex items-center gap-2">
                    {!["COMPLETED", "CANCELLED", "CLOSED"].includes(detailModalClass.status) && (
                      <button
                        type="button"
                        onClick={() => setModalTab("EDIT")}
                        className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs font-bold hover:bg-slate-100 flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Sửa mô tả & lộ trình</span>
                      </button>
                    )}
                    {(detailModalClass.status === "PRIVATE" || detailModalClass.status === "PUBLISHED") && (
                      <button
                        type="button"
                        onClick={() => setModalTab("SETTINGS")}
                        className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary/90 flex items-center gap-1 shadow-sm"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Cài đặt Mở bán (Publish)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 2: EDIT DESCRIPTION & SYLLABUS                        */}
            {/* ========================================================= */}
            {modalTab === "MATERIALS" && (
              <div className="space-y-4">
                <ClassroomMaterialsSection
                  classRoomId={detailModalClass.id}
                  currentUserRole="TUTOR"
                  classRoomDetails={detailModalClass}
                />
              </div>
            )}

            {modalTab === "EDIT" && (
              <div className="space-y-4">
                {/* Readonly Banner for Approved Immutable Fields */}
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl space-y-1">
                  <span className="text-xs font-black text-amber-800 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    Thông số đã duyệt (Khóa - Không thể chỉnh sửa):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px] font-bold text-amber-900">
                    <div>• Học phí: {detailModalClass.pricePerSession?.toLocaleString("vi-VN")} đ/buổi</div>
                    <div>• Số học viên: Tối đa {detailModalClass.maxStudents}</div>
                    <div>• Số buổi: {detailModalClass.sessionsPerWeek} buổi/tuần ({detailModalClass.durationPerSessionMinutes}p)</div>
                  </div>
                </div>

                {/* Form Fields */}
                <div className="space-y-4">
                  {/* Description */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mô tả chi tiết lớp học <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Mô tả mục tiêu, đối tượng học viên, cam kết đầu ra..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  {/* Meeting Link / Address */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {detailModalClass.learningMode === "ONLINE" ? "Link phòng học Online (Google Meet/Zoom)" : "Địa điểm học Offline"}
                    </label>
                    {detailModalClass.learningMode === "ONLINE" ? (
                      <input
                        type="url"
                        value={editMeetingLink}
                        onChange={(e) => setEditMeetingLink(e.target.value)}
                        placeholder="https://meet.google.com/..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-brand-primary"
                      />
                    ) : (
                      <div className="space-y-2">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <select value={editProvinceCode} onChange={(event) => { setEditProvinceCode(event.target.value); setEditCommuneCode(""); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                            <option value="">Chọn tỉnh/thành</option>
                            {provinces.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                          </select>
                          <select value={editCommuneCode} onChange={(event) => setEditCommuneCode(event.target.value)} disabled={!editProvinceCode} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs disabled:opacity-50">
                            <option value="">Tất cả phường/xã</option>
                            {communes.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                          </select>
                        </div>
                        <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Nhập địa điểm lớp..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-brand-primary"
                      />
                      </div>
                    )}
                  </div>

                  {/* Syllabus Chapters */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        Lộ trình học theo Chương:
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditChapters([
                          ...editChapters,
                          { title: `Chương ${editChapters.length + 1}: `, description: "", expectedSessions: 2 }
                        ])}
                        className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Thêm chương
                      </button>
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {editChapters.map((ch, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={ch.title}
                              onChange={(e) => setEditChapters(editChapters.map((c, i) => i === idx ? { ...c, title: e.target.value } : c))}
                              placeholder="Tiêu đề chương..."
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => setEditChapters(editChapters.filter((_, i) => i !== idx))}
                              className="text-rose-600 p-1 hover:bg-rose-50 rounded-lg text-xs font-bold"
                            >
                              Xóa
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ch.description}
                            onChange={(e) => setEditChapters(editChapters.map((c, i) => i === idx ? { ...c, description: e.target.value } : c))}
                            placeholder="Mô tả nội dung chương..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Syllabus file upload option */}
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      Tải file lộ trình (Syllabus) thay thế hoặc đính kèm:
                    </label>
                    {detailModalClass.syllabusFileName && (
                      <button
                        type="button"
                        onClick={handleDownloadSyllabus}
                        className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Xem file: {detailModalClass.syllabusFileName}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleUploadSyllabus(e.target.files[0]);
                        }
                      }}
                      disabled={syllabusUploading}
                      className="flex-1 text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-200 file:text-slate-700 hover:file:bg-slate-300 cursor-pointer"
                    />
                    {syllabusUploading && (
                      <div className="flex items-center gap-1 text-xs font-bold text-indigo-600 shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang tải lên...</span>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Hỗ trợ PDF, Word (.docx), Excel. File này học viên có thể tải về ngay khi vào lớp mà không cần điểm danh.
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalTab("OVERVIEW")}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50"
                  >
                    Quay lại Xem Chi tiết
                  </button>
                  <button
                    type="button"
                    disabled={detailsSubmitting}
                    onClick={handleSaveDetails}
                    className="px-5 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary/90 disabled:opacity-50"
                  >
                    {detailsSubmitting ? "Đang lưu..." : "Lưu Thông Tin Chi Tiết"}
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 2: ENROLLMENT REQUESTS MANAGEMENT                    */}
            {/* ========================================================= */}
            {modalTab === ("REQUESTS" as any) && (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand-primary" /> Danh sách yêu cầu tham gia ({enrollmentRequests.length}):
                  </span>
                  <button
                    type="button"
                    onClick={() => loadRequestsForClass(detailModalClass.id)}
                    className="text-xs font-bold text-brand-primary hover:underline"
                  >
                    Làm mới
                  </button>
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-blue-950 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <p className="font-semibold leading-relaxed">
                      Mục này chỉ dùng để theo dõi. Để chấp nhận hoặc từ chối, hãy mở <strong>Yêu cầu học</strong>;
                      thao tác chấp nhận chỉ hoàn tất sau khi xem và ký hợp đồng EIP-712.
                    </p>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailModalClass(null);
                        onNavigate("requests");
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 font-black text-white shadow-sm transition-colors hover:bg-blue-700"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Mở Yêu cầu học
                    </button>
                  )}
                </div>

                {requestsLoading ? (
                  <div className="p-6 text-center text-slate-400 font-medium">Đang tải danh sách...</div>
                ) : enrollmentRequests.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center text-slate-400 font-medium">
                    Chưa có học viên nào gửi yêu cầu tham gia lớp này.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {enrollmentRequests.map((req) => {
                      const displayName = req.studentName && req.studentName.toLowerCase() !== req.studentEmail?.toLowerCase()
                        ? req.studentName
                        : "Học viên";

                      return (
                        <div key={req.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-slate-900 text-xs font-display">{displayName}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                req.status === "PENDING" ? "bg-amber-100 text-amber-800" :
                                req.status === "ACCEPTED" ? "bg-emerald-100 text-emerald-800" :
                                req.status === "REJECTED" ? "bg-rose-100 text-rose-800" : "bg-slate-200 text-slate-700"
                              }`}>
                                {req.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                              <span>Email:</span>
                              <strong className="text-slate-700 font-bold">{req.studentEmail}</strong>
                            </div>
                          </div>

                          {req.status === "PENDING" && (
                            <span className="shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700">
                              Xử lý tại Yêu cầu học
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 3: MEMBERS TAB (ACCEPTED & ENROLLED STUDENTS)        */}
            {/* ========================================================= */}
            {modalTab === "MEMBERS" && (
              <div className="space-y-4 text-xs">
                {(() => {
                  const memberMap = new Map<string, any>();

                  // Giữ cả thành viên đã chấm dứt để gia sư tra cứu lịch sử lớp.
                  enrollmentRequests
                    .filter((r) => r.status === "ACCEPTED" || r.status === "ENROLLED" || r.status === "CANCELLED")
                    .forEach((r) => {
                      const key = (r.studentEmail || "").trim().toLowerCase();
                      if (key) {
                        memberMap.set(key, {
                          id: r.id,
                          studentName: r.studentName,
                          studentEmail: r.studentEmail,
                          studentPhone: r.studentPhone,
                          status: r.status,
                          joinedDate: r.updatedAt || r.createdAt
                        });
                      }
                    });

                  // 2. Từ Hợp đồng Escrow on-chain của lớp này (Đã nạp cọc)
                  classAgreements
                    .filter((a) => a.status === "ACTIVE" || a.status === "COMPLETED" || a.status === "CANCELLED" || (a as any).onchainFunded || a.status === "PENDING_STUDENT_FUNDING")
                    .forEach((a) => {
                      const key = (a.studentEmail || "").trim().toLowerCase();
                      if (key) {
                        const existing = memberMap.get(key) || {};
                        memberMap.set(key, {
                          ...existing,
                          id: existing.id || a.id,
                          studentName: existing.studentName || a.studentName || "Học viên",
                          studentEmail: a.studentEmail,
                          studentPhone: existing.studentPhone || a.studentPhone,
                          status: existing.status === "CANCELLED"
                            ? "CANCELLED"
                            : a.status === "CANCELLED"
                              ? "CANCELLING"
                              : "ENROLLED",
                          agreementId: a.id,
                          depositAmount: a.totalAmountUsdc,
                          joinedDate: existing.joinedDate || a.createdAt
                        });
                      }
                    });

                  const acceptedMembers = Array.from(memberMap.values());
                  const activeMemberCount = acceptedMembers.filter(
                    (member) => member.status === "ACCEPTED" || member.status === "ENROLLED"
                  ).length;
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-emerald-600" /> Thành viên đang học ({activeMemberCount} / {detailModalClass.maxStudents}) · Lịch sử ({acceptedMembers.length - activeMemberCount})
                        </span>
                        <button
                          type="button"
                          onClick={() => loadRequestsForClass(detailModalClass.id)}
                          className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Làm mới
                        </button>
                      </div>

                      {requestsLoading ? (
                        <div className="p-6 text-center text-slate-400 font-medium">Đang tải danh sách thành viên...</div>
                      ) : acceptedMembers.length === 0 ? (
                        <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center text-slate-400 font-medium space-y-1">
                          <p className="font-bold text-slate-600">Chưa có học viên nào tham gia lớp học này.</p>
                          <p className="text-[11px]">Khi bạn chấp nhận yêu cầu của học viên và học viên hoàn tất nạp cọc Escrow, họ sẽ xuất hiện tại đây.</p>
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                          {acceptedMembers.map((member, index) => {
                            const displayName = member.studentName && member.studentName.toLowerCase() !== member.studentEmail?.toLowerCase()
                              ? member.studentName
                              : 'Học viên';

                            const joinedDate = member.joinedDate
                              ? new Date(member.joinedDate).toLocaleDateString("vi-VN")
                              : "Đã duyệt";
                            const isCancelled = member.status === "CANCELLED";
                            const isCancelling = member.status === "CANCELLING";

                            return (
                              <div
                                key={member.id}
                                className={`p-3.5 border rounded-2xl flex items-center justify-between gap-3 shadow-2xs ${
                                  isCancelled || isCancelling
                                    ? "bg-slate-100 border-slate-300"
                                    : "bg-slate-50 border-slate-200/90"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-900 font-black text-xs flex items-center justify-center border border-indigo-200">
                                    {index + 1}
                                  </div>
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-slate-900 text-xs font-display">{displayName}</span>
                                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border flex items-center gap-1 ${
                                        isCancelled || isCancelling
                                          ? "bg-slate-200 text-slate-700 border-slate-300"
                                          : "bg-emerald-100 text-emerald-800 border-emerald-200"
                                      }`}>
                                        {isCancelled || isCancelling
                                          ? <Lock className="w-3 h-3 text-slate-600" />
                                          : <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                                        {isCancelled ? "ĐÃ CHẤM DỨT" : isCancelling ? "ĐANG ĐỒNG BỘ HỦY" : "ĐANG HỌC"}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-medium flex items-center gap-2">
                                      <span>Email: <strong className="text-slate-700 font-bold">{member.studentEmail}</strong></span>
                                      <span>&bull;</span>
                                      <span>{isCancelled ? "Cập nhật" : "Ngày duyệt"}: <strong className="text-slate-700">{joinedDate}</strong></span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* ========================================================= */}
            {/* TAB 3: VISIBILITY & JOIN MODE SETTINGS                     */}
            {/* ========================================================= */}
            {modalTab === "SETTINGS" && (
              <div className="space-y-5">
                {/* Notice for System Auto Statuses */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs">
                  <span className="font-black text-slate-800 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-brand-primary" /> Lưu ý về Trạng thái Khóa & Đóng lớp tự động:
                  </span>
                  <div className="space-y-1 text-[11px] text-slate-600 font-medium leading-relaxed">
                    <div>• 🔒 <strong>LOCKED (Khóa lớp)</strong>: Hệ thống tự động khóa không nhận thêm đăng ký khi lớp đạt sĩ số tối đa ({detailModalClass.maxStudents} học viên) hoặc đến ngày học bắt đầu ({detailModalClass.startDate}).</div>
                    <div>• 🚫 <strong>CLOSED (Đóng lớp)</strong>: Hệ thống tự động đóng tuyển sinh khi đến ngày học bắt đầu ({detailModalClass.startDate}) mà không có học viên nào tham gia (0 học viên).</div>
                  </div>
                </div>

                {/* Step 1: Visibility Status Selection (Tutor can toggle PRIVATE <-> PUBLISHED) */}
                <div className="space-y-2">
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                    1. Trạng thái hiển thị tuyển sinh của Gia sư:
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTargetStatus("PUBLISHED")}
                      className={`p-3.5 rounded-2xl border text-left transition-all ${
                        targetStatus === "PUBLISHED"
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-black text-xs text-emerald-700 mb-1">
                        <Globe className="w-4 h-4" /> PUBLISHED (Mở bán)
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 block leading-tight">
                        Mở bán công khai trên danh mục cho học viên đăng ký
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTargetStatus("PRIVATE")}
                      className={`p-3.5 rounded-2xl border text-left transition-all ${
                        targetStatus === "PRIVATE"
                          ? "border-slate-500 bg-slate-100 text-slate-900 ring-2 ring-slate-400/20"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-black text-xs text-slate-800 mb-1">
                        <EyeOff className="w-4 h-4" /> PRIVATE (Tạm ngưng)
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 block leading-tight">
                        Tạm ẩn lớp, ngưng nhận đăng ký mới
                      </span>
                    </button>
                  </div>
                </div>

                {/* Step 2: Join Mode Selection */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                    2. Chế độ gửi yêu cầu tham gia (Join Mode):
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTargetJoinMode("OPEN_REQUEST")}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        targetJoinMode === "OPEN_REQUEST"
                          ? "border-brand-primary bg-brand-primary/5 text-brand-primary ring-2 ring-brand-primary/20"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="font-black text-xs block text-brand-primary mb-1">1. Tự do gửi yêu cầu</span>
                      <span className="text-[11px] font-medium text-slate-500 block leading-tight">
                        Mọi học viên tìm thấy lớp đều có thể bấm Tham gia.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTargetJoinMode("INVITE_KEY");
                        if (!targetJoinKey) handleGenerateKey();
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        targetJoinMode === "INVITE_KEY"
                          ? "border-sky-500 bg-sky-50 text-sky-900 ring-2 ring-sky-500/20"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="font-black text-xs block text-sky-700 mb-1">2. Bắt buộc nhập Mã mời (Key)</span>
                      <span className="text-[11px] font-medium text-slate-500 block leading-tight">
                        Chỉ học viên có đúng Key mới được gửi yêu cầu.
                      </span>
                    </button>
                  </div>
                </div>

                {/* Step 3: Invite Key Input if INVITE_KEY selected */}
                {targetJoinMode === "INVITE_KEY" && (
                  <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black uppercase text-sky-900 flex items-center gap-1">
                        <Key className="w-3.5 h-3.5 text-sky-600" /> Mã mời (Invite Key):
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateKey}
                        className="text-[11px] font-bold text-sky-700 hover:underline flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" /> Tạo ngẫu nhiên
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={targetJoinKey}
                        onChange={(e) => setTargetJoinKey(e.target.value.toUpperCase())}
                        placeholder="VD: ABC123 hoặc MATH20A"
                        className="flex-1 px-3 py-2 bg-white border border-sky-300 rounded-xl text-xs font-black text-sky-900 tracking-wider focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={handleCopyKey}
                        className="px-3 py-2 bg-sky-600 text-white rounded-xl text-xs font-bold hover:bg-sky-700 flex items-center gap-1 shrink-0"
                      >
                        {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey ? "Đã chép" : "Sao chép"}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-sky-700 font-medium">
                      💡 Gửi Mã mời này cho học viên 1-1 hoặc nhóm 20 bạn qua tin nhắn/zalo để họ tham gia.
                    </p>
                  </div>
                )}

                {/* Step 3: Buffer Pool Ratio Percentage */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                    3. Cấu hình Tỷ lệ trần danh sách chờ (Buffer Pool %):
                  </label>
                  <select
                    value={targetRatioPercent}
                    onChange={(e) => setTargetRatioPercent(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-brand-primary"
                  >
                    <option value={100}>100% (1.0x - {detailModalClass.maxStudents} hồ sơ)</option>
                    <option value={150}>150% (1.5x - {Math.ceil(detailModalClass.maxStudents * 1.5)} hồ sơ)</option>
                    <option value={160}>160% (1.6x - {Math.ceil(detailModalClass.maxStudents * 1.6)} hồ sơ)</option>
                    <option value={200}>200% (2.0x - {detailModalClass.maxStudents * 2} hồ sơ)</option>
                    <option value={250}>250% (2.5x - {Math.ceil(detailModalClass.maxStudents * 2.5)} hồ sơ)</option>
                    <option value={300}>300% (3.0x - {detailModalClass.maxStudents * 3} hồ sơ)</option>
                  </select>
                  <span className="text-[11px] text-brand-primary font-bold block">
                    ➡️ Giới hạn hồ sơ chờ cùng lúc: {Math.ceil(detailModalClass.maxStudents * (targetRatioPercent / 100))} hồ sơ
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalTab("OVERVIEW")}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50"
                  >
                    Quay lại Xem Chi tiết
                  </button>
                  <button
                    type="button"
                    disabled={visibilitySubmitting}
                    onClick={handleSaveVisibility}
                    className="px-5 py-2.5 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary/90 disabled:opacity-50"
                  >
                    {visibilitySubmitting ? "Đang lưu..." : "Lưu Cài Đặt Mở Bán"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Whole-Class Termination Request Modal (Tutor) */}
      {isTerminationModalOpen && selectedClassForTermination && (() => {
        const activeAgreements = classAgreements.filter(isActiveTerminationAgreement);
        const anchorAgreement = activeAgreements[0];
        if (!anchorAgreement) return null;

        const totalUsdcAllAgreements = activeAgreements.reduce(
          (sum: number, a: any) => sum + (Number(a.totalAmountUsdc) || 0),
          0
        );
        const remainingUsdcAllAgreements = activeAgreements.reduce(
          (sum: number, a: any) => sum + (Number(a.remainingAmountUsdc) || (Math.max(0, (a.totalSessions || 0) - (a.settledSessions || 0)) * (a.pricePerSessionUsdc || 0))),
          0
        );

        const terminationTarget: TerminationAgreementTarget = {
          id: anchorAgreement.id,
          className: selectedClassForTermination.name,
          classroomId: selectedClassForTermination.id,
          tutorWallet: anchorAgreement.tutorWallet,
          studentWallet: anchorAgreement.studentWallet,
          pricePerSessionUsdc: anchorAgreement.pricePerSessionUsdc,
          totalSessions: selectedClassForTermination.totalSessions,
          settledSessions: anchorAgreement.settledSessions || 0,
          totalAmountUsdc: totalUsdcAllAgreements,
          remainingAmountUsdc: remainingUsdcAllAgreements,
          affectedAgreements: activeAgreements.length,
          chainId: anchorAgreement.chainId,
          escrowContractAddress: anchorAgreement.escrowContractAddress,
        };

        return (
          <TerminationRequestModal
            isOpen={isTerminationModalOpen}
            onClose={() => {
              setIsTerminationModalOpen(false);
              setSelectedClassForTermination(null);
            }}
            agreement={terminationTarget}
            activeRole="tutor"
            title={`Đề Xuất Dừng Giảng Dạy & Hủy Lớp: ${selectedClassForTermination.name}`}
            description={`Áp dụng cho ${activeAgreements.length} hợp đồng đang hoạt động • Ký bằng ví gia sư • Tạm dừng lịch tương lai để Ban quản trị xem xét`}
            onSuccess={() => {
              setIsTerminationModalOpen(false);
              setSelectedClassForTermination(null);
              void loadTerminations();
              void loadClasses();
              if (detailModalClass) loadRequestsForClass(detailModalClass.id);
              feedback.success("Đã gửi đề xuất dừng giảng dạy & hủy lớp học kèm chữ ký số xác thực thành công!");
            }}
          />
        );
      })()}

      {shareClass?.publicShareId && (() => {
        const shareUrl = buildClassShareUrl(shareClass.publicShareId);
        const inviteCaption = shareClass.joinMode === "INVITE_KEY" && shareClass.joinKey
          ? `Mã mời tham gia lớp: ${shareClass.joinKey}`
          : undefined;
        const copyText = inviteCaption
          ? `Tham gia lớp học "${shareClass.name}" tại: ${shareUrl}\n${inviteCaption}`
          : shareUrl;

        return (
          <ShareResourceDialog
            open
            onClose={() => setShareClass(null)}
            resourceType="CLASS"
            publicShareId={shareClass.publicShareId}
            title={shareClass.name}
            shareUrl={shareUrl}
            authenticated={authenticated}
            caption={inviteCaption}
            copyText={copyText}
          />
        );
      })()}
    </div>
  );
}

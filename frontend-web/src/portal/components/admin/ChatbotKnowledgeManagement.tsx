import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Database, Loader2, RefreshCw, Search, Trash2 } from "lucide-react";
import { getAdminChatKnowledgeStatus, reindexAdminChatKnowledge, searchAdminKnowledgeDocuments, getAdminKnowledgeDocument, createAdminKnowledgeDocument, saveAdminKnowledgeDocument, listAdminKnowledgeVersions, getAdminKnowledgeVersion, publishAdminKnowledgeDocument, hideAdminKnowledgeDocument, deleteAdminKnowledgeDocument } from "../../../api/chatbot";

type KnowledgeState = "READY" | "INDEXING" | "DEGRADED" | "FAILED";

interface KnowledgeStatus {
  collection: string;
  state: KnowledgeState;
  collectionExists: boolean;
  pointCount: number;
  indexedDocumentCount: number;
  sourceDocumentCount: number;
  sourceChunkCount: number;
  lastAttemptAt?: string | null;
  lastSuccessfulSyncAt?: string | null;
  lastError?: string | null;
  syncInProgress: boolean;
}

interface KnowledgeDocument {
  slug: string;
  title: string;
  status: "BUNDLED" | "DRAFT" | "PUBLISHED" | "HIDDEN";
  latestVersion: number;
  publishedVersion: number | null;
  content: string;
  bundled: boolean;
}

type DocumentOrigin = "ALL" | "BUNDLED" | "ADMIN";
type DocumentStatusFilter = "ALL" | KnowledgeDocument["status"];
type KnowledgeDocumentSummary = Omit<KnowledgeDocument, "content">;
interface KnowledgeDocumentPage {
  items: KnowledgeDocumentSummary[];
  totalElements: number;
  totalPages: number;
}
const PAGE_SIZE = 8;

export function ChatbotKnowledgeManagement() {
  const [status, setStatus] = useState<KnowledgeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [documents, setDocuments] = useState<KnowledgeDocumentSummary[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<KnowledgeDocument | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [originFilter, setOriginFilter] = useState<DocumentOrigin>("ALL");
  const [statusFilter, setStatusFilter] = useState<DocumentStatusFilter>("ALL");
  const [appliedQuery, setAppliedQuery] = useState("");
  const listRequest = useRef(0);
  const [selected, setSelected] = useState<string>("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [versions, setVersions] = useState<number[]>([]);
  const [documentBusy, setDocumentBusy] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [savedTitle, setSavedTitle] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [documentFilter, setDocumentFilter] = useState("");

  const hasUnsavedChanges = mode === "edit" && (title !== savedTitle || content !== savedContent);
  const mayLeaveEditor = () => !hasUnsavedChanges || window.confirm("Nội dung chưa lưu sẽ bị mất. Tiếp tục?");

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedQuery(documentFilter.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [documentFilter]);

  const refreshDocuments = useCallback(async () => {
    const requestId = ++listRequest.current;
    setListLoading(true);
    try {
      const result = await searchAdminKnowledgeDocuments({ query: appliedQuery, status: statusFilter, origin: originFilter, page, size: PAGE_SIZE }) as KnowledgeDocumentPage;
      if (requestId !== listRequest.current) return;
      setDocuments(result.items);
      setTotalElements(result.totalElements);
      setTotalPages(result.totalPages);
      if (page > 0 && page >= result.totalPages) setPage(Math.max(0, result.totalPages - 1));
    } finally {
      if (requestId === listRequest.current) setListLoading(false);
    }
  }, [appliedQuery, statusFilter, originFilter, page]);

  useEffect(() => { void refreshDocuments().catch((e: any) => setError(e?.message || "Không thể tải tài liệu.")); }, [refreshDocuments]);

  const selectDocument = async (slug: string) => {
    if (!mayLeaveEditor()) return;
    const document = await getAdminKnowledgeDocument(slug) as KnowledgeDocument;
    const availableVersions = document.latestVersion > 0 ? (await listAdminKnowledgeVersions(slug)) as number[] : [];
    setSelected(slug);
    setSelectedDocument(document);
    setPreviewVersion(null);
    setTitle(document.title);
    setContent(document.content);
    setSavedTitle(document.title);
    setSavedContent(document.content);
    setVersions(availableVersions);
    setMode("view");
  };

  const startNewDocument = () => {
    if (!mayLeaveEditor()) return;
    setSelected(""); setSelectedDocument(null); setTitle(""); setContent(""); setSavedTitle(""); setSavedContent("");
    setVersions([]); setPreviewVersion(null); setMode("edit");
  };

  const runDocumentAction = async (action: () => Promise<any>, message: string) => {
    setDocumentBusy(true);
    setError(""); setSuccess("");
    try {
      const result = await action();
      await refreshDocuments();
      await refresh();
      setSuccess(message);
      return result;
    } catch (e: any) {
      setError(e?.message || "Thao tác tài liệu thất bại.");
      return null;
    } finally { setDocumentBusy(false); }
  };

  const saveDraft = async () => {
    const result = await runDocumentAction(
      () => selected ? saveAdminKnowledgeDocument(selected, { title, content }) : createAdminKnowledgeDocument({ title, content }),
      "Đã lưu bản nháp. Tài liệu chỉ được chatbot sử dụng sau khi xuất bản."
    );
    if (result) {
      setSelected(result.slug);
      setSelectedDocument(result as KnowledgeDocument);
      setPreviewVersion(null);
      setSavedTitle(result.title);
      setSavedContent(result.content);
      setTitle(result.title);
      setContent(result.content);
      setMode("view");
      setVersions((await listAdminKnowledgeVersions(result.slug)) as number[]);
    }
  };

  const publish = async (version: number) => {
    if (!selected || !window.confirm(`Xuất bản phiên bản ${version}? Nội dung sẽ được chatbot sử dụng sau khi đồng bộ.`)) return;
    const result = await runDocumentAction(() => publishAdminKnowledgeDocument(selected, version), "Đã xuất bản và đồng bộ tài liệu.");
    if (result) { setSelectedDocument(result as KnowledgeDocument); setMode("view"); }
  };

  const hide = async () => {
    if (!selected || !window.confirm("Ẩn tài liệu này khỏi kho tri thức chatbot?")) return;
    const result = await runDocumentAction(() => hideAdminKnowledgeDocument(selected), "Đã ẩn tài liệu khỏi chatbot.");
    if (result) setSelectedDocument(result as KnowledgeDocument);
  };

  const deleteDocument = async () => {
    if (!selected || !selectedDocument || selectedDocument.bundled || documentBusy || hasUnsavedChanges) return;
    if (!window.confirm(`Xóa vĩnh viễn “${selectedDocument.title}” cùng toàn bộ phiên bản? Nội dung sẽ bị gỡ khỏi chatbot và không thể khôi phục.`)) return;
    setDocumentBusy(true); setError(""); setSuccess("");
    try {
      await deleteAdminKnowledgeDocument(selected);
      setSelected(""); setSelectedDocument(null); setTitle(""); setContent("");
      setSavedTitle(""); setSavedContent(""); setVersions([]); setPreviewVersion(null); setMode("view");
      await refreshDocuments();
      await refresh();
      setSuccess("Đã xóa vĩnh viễn tài liệu và toàn bộ phiên bản khỏi kho tri thức.");
    } catch (e: any) {
      setError(e?.message || "Không thể xóa tài liệu. Vui lòng thử lại.");
    } finally { setDocumentBusy(false); }
  };

  const preview = async (version: number) => {
    if (!selected) return;
    if (!mayLeaveEditor()) return;
    try {
      const result = await getAdminKnowledgeVersion(selected, version) as { title: string; content: string };
      setTitle(result.title);
      setContent(result.content);
      setPreviewVersion(version);
      setMode("view");
    } catch (e: any) { setError(e?.message || "Không thể xem phiên bản."); }
  };

  const readMarkdown = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".md") || file.size > 262144) {
      setError("Chỉ nhận file .md tối đa 256 KiB."); return;
    }
    setContent((await file.text()).replace(/^\uFEFF/, ""));
    if (!title) setTitle(file.name.replace(/\.md$/i, ""));
    setPreviewVersion(null);
    setMode("edit");
  };

  const refresh = useCallback(async () => {
    try {
      const next = await getAdminChatKnowledgeStatus();
      setStatus(next as KnowledgeStatus);
      setError("");
    } catch (requestError: any) {
      setError(requestError?.message || "Không thể tải trạng thái kho tri thức chatbot.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, status?.syncInProgress ? 2500 : 15000);
    return () => window.clearInterval(timer);
  }, [refresh, status?.syncInProgress]);

  const reindex = async () => {
    if (processing || status?.syncInProgress) return;
    if (!window.confirm("Đồng bộ lại toàn bộ tài liệu Markdown vào kho tri thức chatbot? Dữ liệu đang phục vụ sẽ được giữ trong quá trình đồng bộ.")) {
      return;
    }
    setProcessing(true);
    setError("");
    setSuccess("");
    try {
      const result: any = await reindexAdminChatKnowledge();
      setSuccess(`Đồng bộ hoàn tất: ${result.pointsInserted ?? 0} cập nhật, ${result.pointsSkipped ?? 0} giữ nguyên, ${result.pointsDeleted ?? 0} stale chunk đã xóa.`);
      await refresh();
    } catch (requestError: any) {
      setError(requestError?.message || "Không thể đồng bộ kho tri thức chatbot.");
      await refresh();
    } finally {
      setProcessing(false);
    }
  };

  const state = status?.state || "FAILED";
  const ready = state === "READY";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-blue-600">AI Chatbot</p>
          <h1 className="mt-1 text-2xl font-black text-slate-950">Kho tri thức EduConnect</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Theo dõi collection Qdrant và đồng bộ tài liệu Markdown dùng để trả lời có nguồn.</p>
        </div>
        <button
          type="button"
          onClick={reindex}
          disabled={loading || processing || status?.syncInProgress}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {(processing || status?.syncInProgress) ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {(processing || status?.syncInProgress) ? "Đang đồng bộ" : "Đồng bộ lại"}
        </button>
      </div>

      {error && <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

      {loading ? (
        <div className="grid min-h-56 place-items-center rounded-2xl border border-slate-200 bg-white"><Loader2 className="h-7 w-7 animate-spin text-blue-600" /></div>
      ) : (
        <>
          <section className={`rounded-2xl border p-5 ${ready ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/70"}`}>
            <div className="flex items-start gap-3">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${ready ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}>
                {state === "INDEXING" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Database className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-black text-slate-950">Trạng thái: {state}</p>
                <p className="mt-1 break-all text-xs font-semibold text-slate-600">Collection: {status?.collection || "—"}</p>
                {status?.lastError && <p className="mt-2 text-sm font-semibold text-amber-800">{status.lastError}</p>}
              </div>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Markdown nguồn" value={status?.sourceDocumentCount ?? 0} />
            <Metric label="Tài liệu đã index" value={status?.indexedDocumentCount ?? 0} />
            <Metric label="Chunk nguồn" value={status?.sourceChunkCount ?? 0} />
            <Metric label="Point trong Qdrant" value={status?.pointCount ?? 0} />
          </section>

          <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2">
            <TimeValue label="Lần thử gần nhất" value={status?.lastAttemptAt} />
            <TimeValue label="Đồng bộ thành công gần nhất" value={status?.lastSuccessfulSyncAt} />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-slate-950">Quản lý tài liệu tri thức</h2>
            <p className="mt-1 text-sm text-slate-600">Nội dung xuất bản được dùng để trả lời công khai. Kiểm tra thông tin nhạy cảm trước khi xuất bản.</p>
            <div className="mt-5 grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
              <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
                <button type="button" onClick={startNewDocument} disabled={documentBusy} className="w-full rounded-lg bg-blue-600 px-3 py-2.5 text-left text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">+ Tài liệu mới</button>
                <div className="relative mt-3">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input type="search" aria-label="Tìm tài liệu" placeholder="Tìm tên hoặc tên file..." value={documentFilter} onChange={(event) => { setPage(0); setDocumentFilter(event.target.value); }} className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500" />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-xs font-bold text-slate-600">Nguồn
                    <select aria-label="Lọc theo nguồn" value={originFilter} onChange={(event) => { setPage(0); setOriginFilter(event.target.value as DocumentOrigin); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-medium text-slate-800">
                      <option value="ALL">Tất cả</option><option value="BUNDLED">Tài liệu gốc</option><option value="ADMIN">Admin tạo</option>
                    </select>
                  </label>
                  <label className="text-xs font-bold text-slate-600">Trạng thái
                    <select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={(event) => { setPage(0); setStatusFilter(event.target.value as DocumentStatusFilter); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-medium text-slate-800">
                      <option value="ALL">Tất cả</option><option value="BUNDLED">Bản gốc</option><option value="DRAFT">Bản nháp</option><option value="PUBLISHED">Đã xuất bản</option><option value="HIDDEN">Đã ẩn</option>
                    </select>
                  </label>
                </div>
                <p className="mt-3 text-xs font-semibold text-slate-500" aria-live="polite">{listLoading ? "Đang tải tài liệu..." : `${totalElements} tài liệu phù hợp`}</p>
                <div className="mt-2 max-h-[32rem] space-y-2 overflow-y-auto pr-1">
                  {!listLoading && documents.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-8 text-center text-sm text-slate-500">Không tìm thấy tài liệu phù hợp.</p>}
                  {documents.map((document) => <button key={document.slug} type="button" onClick={() => { void selectDocument(document.slug).catch((e: any) => setError(e?.message || "Không thể mở tài liệu.")); }} className={`w-full rounded-xl border bg-white p-3 text-left text-sm transition ${selected === document.slug ? "border-blue-500 ring-1 ring-blue-200" : "border-slate-200 hover:border-blue-300 hover:shadow-sm"}`}>
                    <span className="flex items-start justify-between gap-2"><span className="min-w-0 font-bold text-slate-900">{document.title}</span><span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${document.status === "PUBLISHED" || document.status === "BUNDLED" ? "bg-emerald-50 text-emerald-700" : document.status === "DRAFT" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{knowledgeStatusLabel(document.status)}</span></span>
                    <span className="mt-1 block truncate text-xs text-slate-500" title={`${document.slug}.md`}>{document.slug}.md</span>
                    <span className="mt-1 block text-xs text-slate-600">{document.bundled ? "Tài liệu gốc" : "Tài liệu Admin"}{document.latestVersion > (document.publishedVersion || 0) ? " · Có bản nháp mới" : ""}</span>
                  </button>)}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                  <span className="text-slate-600">{totalElements === 0 ? "0 tài liệu" : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, totalElements)} / ${totalElements}`}</span>
                  <div className="flex items-center gap-2"><button type="button" disabled={page === 0 || listLoading} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold text-slate-700 disabled:opacity-40">Trước</button><span className="whitespace-nowrap text-slate-600">{totalPages === 0 ? 0 : page + 1}/{totalPages}</span><button type="button" disabled={page + 1 >= totalPages || listLoading} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold text-slate-700 disabled:opacity-40">Sau</button></div>
                </div>
              </div>
              <div className="min-w-0 space-y-3">
                {!selected && mode === "view" ? <div className="grid min-h-72 place-items-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">Chọn một tài liệu để xem nội dung hoặc tạo tài liệu mới.</div> : <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="min-w-0"><h3 className="text-lg font-black text-slate-900">{title || "Tài liệu mới"}</h3><p className="break-all text-xs text-slate-500">{selected ? `${selected}.md` : "Chưa lưu"}{previewVersion !== null ? ` · Đang xem phiên bản ${previewVersion}` : selected ? " · Đang xem nội dung mới nhất" : ""}</p></div>
                    {mode === "view" && <button type="button" onClick={() => setMode("edit")} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white">Chỉnh sửa nội dung</button>}
                  </div>
                  {mode === "view" ? <div className="max-h-[34rem] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-6"><MarkdownDocumentPreview content={content} /></div> : <>
                    <label className="block text-sm font-bold text-slate-700">Tiêu đề<input value={title} onChange={(event) => { setTitle(event.target.value); setPreviewVersion(null); }} maxLength={180} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5" /></label>
                    <label className="block text-sm font-bold text-slate-700">Nội dung Markdown<textarea value={content} onChange={(event) => { setContent(event.target.value); setPreviewVersion(null); }} rows={16} className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" placeholder="# Tiêu đề\n\n## Chủ đề\nNội dung..." /></label>
                    <label className="block text-sm text-slate-600">Hoặc tải file .md từ máy<input type="file" accept=".md,text/markdown" onChange={(event) => { void readMarkdown(event.target.files?.[0]); event.target.value = ""; }} className="mt-1 block w-full text-sm" /></label>
                    <div className="flex flex-wrap gap-2"><button type="button" disabled={documentBusy || !title.trim() || !content.trim() || !hasUnsavedChanges} onClick={() => { void saveDraft(); }} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Lưu bản nháp</button><button type="button" onClick={() => { if (!mayLeaveEditor()) return; setTitle(savedTitle); setContent(savedContent); setMode("view"); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Hủy chỉnh sửa</button></div>
                  </>}
                  {selected && <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                    {versions.length > 0 && <button type="button" disabled={documentBusy || hasUnsavedChanges || previewVersion !== null} onClick={() => { void publish(versions[0]); }} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Xuất bản bản mới nhất</button>}
                    <button type="button" disabled={documentBusy || hasUnsavedChanges || selectedDocument?.status === "BUNDLED"} onClick={() => { void hide(); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">Ẩn khỏi chatbot</button>
                    {selectedDocument && !selectedDocument.bundled && <button type="button" disabled={documentBusy || hasUnsavedChanges || processing || status?.syncInProgress} onClick={() => { void deleteDocument(); }} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" />Xóa vĩnh viễn</button>}
                  </div>}
                  {selectedDocument?.bundled && <p className="text-xs text-slate-500">Tài liệu gốc đi kèm source của hệ thống nên không thể xóa vĩnh viễn trên website.</p>}
                  {versions.length > 0 && <div className="text-sm text-slate-600">Lịch sử phiên bản: {versions.map((version) => <button key={version} type="button" disabled={documentBusy} onClick={() => { void preview(version); }} className="mr-2 rounded border border-slate-300 px-2 py-1 text-blue-700 disabled:opacity-50">Xem v{version}{selectedDocument?.publishedVersion === version ? " (đang dùng)" : ""}</button>)}{previewVersion !== null && <button type="button" disabled={documentBusy || hasUnsavedChanges} onClick={() => { void publish(previewVersion); }} className="rounded bg-amber-100 px-3 py-1 font-bold text-amber-900 disabled:opacity-50">Xuất bản lại v{previewVersion}</button>}</div>}
                </>}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-slate-950">{value}</p></div>;
}

function TimeValue({ label, value }: { label: string; value?: string | null }) {
  const formatted = value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "medium" }).format(new Date(value)) : "Chưa có";
  return <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 font-bold text-slate-800">{formatted}</p></div>;
}

function knowledgeStatusLabel(status: KnowledgeDocument["status"]) {
  return ({ BUNDLED: "Đang dùng bản gốc", DRAFT: "Bản nháp", PUBLISHED: "Đã xuất bản", HIDDEN: "Đã ẩn" })[status];
}

function MarkdownDocumentPreview({ content }: { content: string }) {
  const lines = content.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  return <div className="space-y-2 text-sm leading-7 text-slate-700">
    {lines.map((line, index) => {
      const text = line.trim();
      if (!text) return <div key={index} className="h-2" />;
      if (text.startsWith("# ")) return <h3 key={index} className="pb-1 text-xl font-black text-slate-950">{text.slice(2)}</h3>;
      if (text.startsWith("## ")) return <h4 key={index} className="pt-3 text-base font-black text-slate-900">{text.slice(3)}</h4>;
      if (text.startsWith("### ")) return <h5 key={index} className="pt-2 font-bold text-slate-900">{text.slice(4)}</h5>;
      if (/^[-*] /.test(text)) return <p key={index} className="pl-5 before:mr-2 before:content-['•']">{text.slice(2)}</p>;
      if (/^\d+\. /.test(text)) return <p key={index} className="pl-5">{text}</p>;
      return <p key={index} className="whitespace-pre-wrap break-words">{text}</p>;
    })}
  </div>;
}

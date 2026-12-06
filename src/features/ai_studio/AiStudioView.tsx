import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  Eye,
  FileSearch,
  FileText,
  Globe,
  Layers,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Plug,
  RefreshCw,
  Scale,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  buildComprehensiveMizanContext,
  buildFullSemanticSearchCorpus,
  buildIntentScopedContext,
} from '../../engine/aiContextEngine';
import {
  authFetch,
  getApiBaseUrl,
  getGeminiApiKey,
  hasConfiguredRemoteBackend,
  isLocalApkHost,
  openLiveSocket,
  resolveApiUrl,
  setGeminiApiKey,
} from '../../services/apiClient';
import {
  runSmartChat,
  runSmartDecision,
  runSmartDocAnalysis,
  runSmartFullAudit,
  runSmartSemanticSearch,
} from '../../services/localAiEngine';
import { firebaseService, type CloudNote } from '../../services/firebaseService';
import { hapticsService } from '../../services/hapticsService';
import { toolsStorage } from '../../services/toolsStorage';
import type { MizanState } from '../../types/mizan';

interface AiStudioViewProps {
  state: MizanState;
  authUid: string | null;
}

type AiToolTab = 'audit' | 'chat' | 'voice' | 'decide' | 'search' | 'docs' | 'mcp';

interface FullAuditReport {
  model: string;
  generatedAt: string;
  totalDataPoints: number;
  connectedModulesCount: number;
  overallSynthesis: string;
  balanceVerdict: string;
  crossDomainPatterns: Array<{
    title: string;
    domains: string;
    insight: string;
  }>;
  blindSpots: string[];
  actionPlan7Days: Array<{
    domain: string;
    action: string;
    impact: string;
  }>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelLabel?: string;
}

type DecisionAnswerPayload =
  | { type: 'noul'; noul: number; confidence: number }
  | {
      type: 'choice';
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    }
  | {
      type: 'score';
      score: number;
      confidence: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
    };

interface SearchCandidate {
  id: string;
  title: string;
  domain: string;
  text: string;
}

interface SearchMatchResult extends SearchCandidate {
  score: number;
  percent: number;
}

const DOMAIN_ARABIC_LABELS: Record<string, string> = {
  spirit: 'الروح والصلاة',
  focus: 'التركيز والأهداف',
  body: 'الجسد واللياقة',
  finance: 'المال والأمنيات',
  health: 'الصحة والتعافي',
  shield: 'الدرع والانضباط',
  wardrobe: 'الخزانة',
  garage: 'الكراج',
  notes: 'ملاحظات السحابة',
  other: 'عام',
};

const DOC_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
};

function float32PcmToBase64(input: Float32Array): string {
  const int16 = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const AiStudioView: React.FC<AiStudioViewProps> = ({ state, authUid }) => {
  const [activeTool, setActiveTool] = useState<AiToolTab>('audit');
  const [cloudNotes, setCloudNotes] = useState<CloudNote[]>([]);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  useEffect(() => {
    if (!authUid) {
      setCloudNotes([]);
      return;
    }
    void firebaseService
      .listNotes(authUid)
      .then((list) => setCloudNotes(list))
      .catch(() => setCloudNotes([]));
  }, [authUid, savedNoteId]);

  const toolsState = useMemo(() => toolsStorage.load(), [state.updatedAt]);
  const comprehensiveContext = useMemo(
    () => buildComprehensiveMizanContext(state, toolsState, cloudNotes),
    [state, toolsState, cloudNotes]
  );

  // ==========================================
  // 0. Holistic All-Data AI Audit (/api/ai/full-audit)
  // ==========================================
  const [auditReport, setAuditReport] = useState<FullAuditReport | null>(() => {
    try {
      const raw = localStorage.getItem('mizan:v1:full_ai_audit');
      return raw ? (JSON.parse(raw) as FullAuditReport) : null;
    } catch {
      return null;
    }
  });
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const handleRunFullAudit = async () => {
    if (auditLoading) return;
    hapticsService.medium();
    setAuditLoading(true);
    setAuditError(null);

    try {
      const nextReport = await runSmartFullAudit({
        state,
        userName: state.profile?.name || 'صديقي',
        totalDataPoints: comprehensiveContext.coverageStats.totalDataPoints,
        connectedModulesCount: comprehensiveContext.coverageStats.connectedModulesCount,
        fullAppContext: comprehensiveContext.fullMarkdownReport,
      });
      setAuditReport(nextReport);
      try {
        localStorage.setItem('mizan:v1:full_ai_audit', JSON.stringify(nextReport));
      } catch {
        // ignore quota error
      }
      hapticsService.success();
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'تعذر إجراء التحليل الشامل لجميع البيانات.');
    } finally {
      setAuditLoading(false);
    }
  };

  // ==========================================
  // 1. Multi-Turn Chatbot State
  // ==========================================
  const [chatModel, setChatModel] = useState<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'>(
    'gemini-4-hydrogen'
  );
  const [thinkingLevel, setThinkingLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
  const [includeMizanContext, setIncludeMizanContext] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: `مرحباً ${state.profile?.name || 'صديقي'}، أستطيع الآن قراءة جميع بياناتك في مِيزَان (الصلوات، القرآن، التركيز، النوم، التمارين، الصحة، المال والأمنيات، الدرع، والأدوات). اسألني عن أي ربط أو خطة عملية.`,
      modelLabel: 'gemini-4-hydrogen',
    },
  ]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, chatLoading]);

  const handleSendChat = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || chatLoading) return;
    hapticsService.light();
    setChatError(null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setChatInput('');
    setChatLoading(true);

    try {
      const scoped = includeMizanContext
        ? buildIntentScopedContext(text, state, toolsState, cloudNotes)
        : null;
      const data = await runSmartChat({
        model: chatModel,
        thinkingLevel,
        contextSummary: scoped ? scoped.contextText : undefined,
        fullAppContext: scoped ? scoped.contextText : undefined,
        messages: nextHistory
          .filter((m) => m.id !== 'welcome')
          .map((m) => ({ role: m.role, text: m.text })),
        state,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.reply,
          modelLabel: data.modelLabel,
        },
      ]);
      hapticsService.success();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveReplyToCloud = async (msg: ChatMessage) => {
    if (!authUid) return;
    try {
      const id = `note_${Date.now()}`;
      await firebaseService.saveNote(authUid, {
        id,
        title: msg.text.slice(0, 60) + (msg.text.length > 60 ? '...' : ''),
        domain: 'focus',
        content: msg.text,
      });
      setSavedNoteId(msg.id);
      hapticsService.success();
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'تعذر حفظ الملاحظة في السحابة.'
      );
    }
  };

  // ==========================================
  // 2. Live Voice Conversations (gemini-3.8-live)
  // ==========================================
  const [voiceName, setVoiceName] = useState<'Zephyr' | 'Kore' | 'Charon' | 'Fenrir' | 'Puck'>(
    'Zephyr'
  );
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTextNudge, setVoiceTextNudge] = useState('');
  const [transcriptLines, setTranscriptLines] = useState<
    Array<{ id: string; speaker: 'user' | 'model'; text: string }>
  >([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = voiceMuted;
  }, [voiceMuted]);

  const stopVoiceSession = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;

    try {
      void inputCtxRef.current?.close();
    } catch {
      // ignore
    }
    inputCtxRef.current = null;

    try {
      void outputCtxRef.current?.close();
    } catch {
      // ignore
    }
    outputCtxRef.current = null;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setVoiceStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, []);

  const schedulePlaybackChunk = (base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    const floatData = base64PcmToFloat32(base64Audio);
    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);

    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startVoiceSession = async () => {
    if (voiceStatus === 'connecting' || voiceStatus === 'live') return;
    setVoiceError(null);
    setVoiceStatus('connecting');
    hapticsService.medium();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      const ws = await openLiveSocket(voiceName);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
            closed?: boolean;
          };

          if (payload.error) {
            setVoiceError(payload.error);
            stopVoiceSession();
            setVoiceStatus('error');
            return;
          }
          if (payload.ready) {
            setVoiceStatus('live');
            hapticsService.success();
          }
          if (payload.interrupted) {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = 0;
          }
          if (payload.audio) {
            schedulePlaybackChunk(payload.audio);
          }
          if (payload.inputTranscript) {
            setTranscriptLines((prev) => [
              ...prev.slice(-18),
              { id: `vi_${Date.now()}_${Math.random()}`, speaker: 'user', text: payload.inputTranscript! },
            ]);
          }
          if (payload.outputTranscript) {
            setTranscriptLines((prev) => [
              ...prev.slice(-18),
              { id: `vo_${Date.now()}_${Math.random()}`, speaker: 'model', text: payload.outputTranscript! },
            ]);
          }
          if (payload.closed) {
            stopVoiceSession();
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onerror = () => {
        setVoiceError('تعذر فتح قناة الصوت المباشر مع الخادم.');
        stopVoiceSession();
        setVoiceStatus('error');
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopVoiceSession();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (mutedRef.current) return;
        const activeWs = wsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const base64 = float32PcmToBase64(e.inputBuffer.getChannelData(0));
        activeWs.send(JSON.stringify({ audio: base64 }));
      };
    } catch (err) {
      stopVoiceSession();
      setVoiceStatus('error');
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'تعذر الوصول إلى الميكروفون. يرجى السماح بالإذن في المتصفح.'
      );
    }
  };

  const handleSendVoiceNudge = () => {
    const txt = voiceTextNudge.trim();
    if (!txt || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: txt }));
    setTranscriptLines((prev) => [
      ...prev.slice(-18),
      { id: `vt_${Date.now()}`, speaker: 'user', text: txt },
    ]);
    setVoiceTextNudge('');
  };

  // ==========================================
  // 3. Decisions API (gemini-decision-1)
  // ==========================================
  const [decisionType, setDecisionType] = useState<'noul' | 'choice' | 'score'>('noul');
  const [decisionInput, setDecisionInput] = useState(
    'أفكر في شراء سماعة عازلة للضوضاء بسعر 650 ر.س بينما رصيدي المتاح 1,400 ر.س وهدفي الأسبوعي إنهاء مشروع الدراسة.'
  );
  const [decisionInstructions, setDecisionInstructions] = useState(
    'هل يخدم هذا الشراء الآن استقرار المستخدم المالي والتركيز دون إضعاف احتياطي الطوارئ؟'
  );
  const [choiceKeysText, setChoiceKeysText] = useState(
    'spirit:العبادة والصلوات\nfocus:الدراسة والعمل العميق\nbody:اللياقة والنوم\nfinance:المال والشراء\nhealth:الصحة والتعافي\nshield:حماية العادات\nother:مهمة عامة أخرى'
  );
  const [scoreLevelsText, setScoreLevelsText] = useState(
    'غير مستعد أو مشتت الآن\nجاهزية محدودة تتطلب تهيئة\nجاهزية متوازنة لكتلة قصيرة\nجاهزية عالية لعمل عميق مركز'
  );
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionResult, setDecisionResult] = useState<DecisionAnswerPayload | null>(null);

  const applyDecisionPreset = (mode: 'noul' | 'choice' | 'score') => {
    setDecisionType(mode);
    setDecisionResult(null);
    setDecisionError(null);
    if (mode === 'noul') {
      setDecisionInput(
        'أفكر في شراء سماعة عازلة للضوضاء بسعر 650 ر.س بينما رصيدي المتاح 1,400 ر.س وهدفي الأسبوعي إنهاء مشروع الدراسة.'
      );
      setDecisionInstructions(
        'هل يخدم هذا الشراء الآن استقرار المستخدم المالي والتركيز دون إضعاف احتياطي الطوارئ؟'
      );
    } else if (mode === 'choice') {
      setDecisionInput('مراجعة حفظ سورة الملك 15 دقيقة بعد صلاة الفجر غداً');
      setDecisionInstructions('إلى أي مجال داخل مِيزَان ينتمي هذا النشاط؟');
    } else {
      setDecisionInput('نمت 7.5 ساعات وأنهيت صلاة الفجر وأمامي ساعتان بدون مقاطعات قبل الظهر.');
      setDecisionInstructions('ما مستوى جاهزية المستخدم الآن لإنجاز جلسة عمل عميق 50 دقيقة؟');
    }
  };

  const handleRunDecision = async () => {
    if (!decisionInput.trim() || !decisionInstructions.trim() || decisionLoading) return;
    hapticsService.light();
    setDecisionLoading(true);
    setDecisionError(null);
    setDecisionResult(null);

    try {
      const choiceCriteria: Record<string, string> = {};
      if (decisionType === 'choice') {
        choiceKeysText.split('\n').forEach((line) => {
          const idx = line.indexOf(':');
          if (idx > 0) {
            const k = line.slice(0, idx).trim();
            const v = line.slice(idx + 1).trim();
            if (k) choiceCriteria[k] = v;
          } else if (line.trim()) {
            choiceCriteria[line.trim()] = line.trim();
          }
        });
      }

      const scoreCriteria =
        decisionType === 'score'
          ? scoreLevelsText
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
          : undefined;

      const answer = await runSmartDecision({
        input: decisionInput,
        questionType: decisionType,
        instructions: decisionInstructions,
        choiceCriteria: decisionType === 'choice' ? choiceCriteria : undefined,
        scoreCriteria,
      });

      setDecisionResult(answer);
      hapticsService.success();
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'فشل الاتصال بمحرك القرارات.');
    } finally {
      setDecisionLoading(false);
    }
  };

  // ==========================================
  // 4. Smart Semantic Search (gemini-embedding-2)
  // ==========================================
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchMatchResult[]>([]);

  const searchCorpus = useMemo<SearchCandidate[]>(
    () => buildFullSemanticSearchCorpus(state, toolsState, cloudNotes),
    [state, toolsState, cloudNotes]
  );

  const handleRunSemanticSearch = async () => {
    const q = searchQuery.trim();
    if (!q || searchLoading) return;
    hapticsService.light();
    setSearchLoading(true);
    setSearchError(null);

    try {
      const results = await runSmartSemanticSearch({
        query: q,
        candidates: searchCorpus,
      });
      setSearchResults(results.slice(0, 8));
      hapticsService.success();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'حدث خطأ في البحث الذكي.');
    } finally {
      setSearchLoading(false);
    }
  };

  // ==========================================
  // 5. Document & File Analyzer (gemini-4-hydrogen)
  // ==========================================
  const [docFile, setDocFile] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
    sizeLabel: string;
  } | null>(null);
  const [docTask, setDocTask] = useState<'summary' | 'extract' | 'qa'>('summary');
  const [docQuestion, setDocQuestion] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<string | null>(null);

  const handleSelectDocument = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError(null);
    setDocResult(null);

    if (file.size > 16 * 1024 * 1024) {
      setDocError('الحد الأقصى للملف هو 16 ميجابايت.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const resolvedMime = file.type || DOC_MIME_MAP[ext] || 'application/octet-stream';

    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
      setDocFile({
        name: file.name,
        mimeType: resolvedMime,
        base64Data: base64,
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      });
    };
    reader.onerror = () => {
      setDocError('تعذر قراءة الملف من جهازك.');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeDocument = async () => {
    if (!docFile || docLoading) return;
    if (docTask === 'qa' && !docQuestion.trim()) {
      setDocError('يرجى كتابة سؤالك حول الملف أولاً.');
      return;
    }

    hapticsService.light();
    setDocLoading(true);
    setDocError(null);
    setDocResult(null);

    try {
      const analysis = await runSmartDocAnalysis({
        fileName: docFile.name,
        mimeType: docFile.mimeType,
        base64Data: docFile.base64Data,
        task: docTask,
        question: docQuestion.trim(),
      });
      setDocResult(analysis);
      hapticsService.success();
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'فشل تحليل المستند.');
    } finally {
      setDocLoading(false);
    }
  };

  // ==========================================
  // 6. Gemini MCP Server & Remote MCP Runner
  // ==========================================
  const [mcpInfo, setMcpInfo] = useState<{
    endpointUrl: string;
    serverName: string;
    protocolVersion: string;
    tools: Array<{ name: string; description: string }>;
  } | null>(null);
  const [mcpCopiedKey, setMcpCopiedKey] = useState<'url' | 'config' | null>(null);
  const [mcpLocalTool, setMcpLocalTool] = useState<
    | 'gemini_ask'
    | 'gemini_decide'
    | 'gemini_semantic_rank'
    | 'mizan_daily_brief'
    | 'mizan_full_analysis'
  >('mizan_full_analysis');
  const [mcpLocalInput, setMcpLocalInput] = useState('رتب لي 3 خطوات هادئة لتركيز 50 دقيقة');
  const [mcpLocalLoading, setMcpLocalLoading] = useState(false);
  const [mcpLocalOutput, setMcpLocalOutput] = useState<string | null>(null);
  const [mcpLocalError, setMcpLocalError] = useState<string | null>(null);

  const [remoteMcpName, setRemoteMcpName] = useState('mizan-gemini');
  const [remoteMcpUrl, setRemoteMcpUrl] = useState('');
  const [remoteMcpToken, setRemoteMcpToken] = useState('');
  const [remoteMcpModel, setRemoteMcpModel] = useState<'gemini-3.1-flash-lite' | 'gemini-4-hydrogen'>(
    'gemini-3.1-flash-lite'
  );
  const [remoteMcpPrompt, setRemoteMcpPrompt] = useState('');
  const [remoteMcpLoading, setRemoteMcpLoading] = useState(false);
  const [remoteMcpError, setRemoteMcpError] = useState<string | null>(null);
  const [remoteMcpResult, setRemoteMcpResult] = useState<{
    output: string;
    steps: Array<{ type: string; detail: string }>;
  } | null>(null);

  useEffect(() => {
    if (activeTool !== 'mcp') return;
    let active = true;
    void fetch(resolveApiUrl('/api/mcp/info'))
      .then((r) => r.json())
      .then(
        (data: {
          endpointUrl?: string;
          serverName?: string;
          protocolVersion?: string;
          tools?: Array<{ name: string; description: string }>;
        }) => {
          if (!active || !data.endpointUrl) return;
          setMcpInfo({
            endpointUrl: data.endpointUrl,
            serverName: data.serverName || 'mizan-gemini-mcp',
            protocolVersion: data.protocolVersion || '2025-03-26',
            tools: data.tools || [],
          });
          setRemoteMcpUrl((prev) => prev || data.endpointUrl || '');
        }
      )
      .catch(() => {
        // fallback computed from window.location
        if (!active) return;
        const fallbackUrl = `${window.location.origin}/mcp`;
        setMcpInfo({
          endpointUrl: fallbackUrl,
          serverName: 'mizan-gemini-mcp',
          protocolVersion: '2025-03-26',
          tools: [],
        });
        setRemoteMcpUrl((prev) => prev || fallbackUrl);
      });
    return () => {
      active = false;
    };
  }, [activeTool]);

  const handleCopyMcp = (kind: 'url' | 'config') => {
    const endpoint = mcpInfo?.endpointUrl || `${window.location.origin}/mcp`;
    const text =
      kind === 'url'
        ? endpoint
        : JSON.stringify(
            {
              mcpServers: {
                'mizan-gemini': {
                  url: endpoint,
                },
              },
            },
            null,
            2
          );
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      hapticsService.success();
      setMcpCopiedKey(kind);
      setTimeout(() => setMcpCopiedKey(null), 2200);
    }
  };

  const handleCallBuiltInMcp = async () => {
    const val = mcpLocalInput.trim();
    if (!val || mcpLocalLoading) return;
    hapticsService.light();
    setMcpLocalLoading(true);
    setMcpLocalError(null);
    setMcpLocalOutput(null);

    let args: Record<string, unknown> = { prompt: val };
    if (mcpLocalTool === 'gemini_decide') {
      args = { input: val, instructions: 'هل هذا الخيار مناسب ومثمر الآن؟' };
    } else if (mcpLocalTool === 'gemini_semantic_rank') {
      const items = state.anchors.map((a) => `${a.title}: ${a.subtitle}`);
      args = {
        query: val,
        items: items.length > 0 ? items : ['صلاة الفجر', 'كتلة تركيز عميق', 'مراجعة القرآن'],
      };
    } else if (mcpLocalTool === 'mizan_daily_brief') {
      args = { focusGoal: val, energyLevel: 'medium' };
    } else if (mcpLocalTool === 'mizan_full_analysis') {
      args = {
        fullAppContext: comprehensiveContext.fullMarkdownReport,
        question: val,
      };
    }

    try {
      const res = await authFetch('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: mcpLocalTool,
            arguments: args,
          },
        }),
      });
      const data = (await res.json()) as {
        result?: { content?: Array<{ text?: string }>; isError?: boolean };
        error?: { message?: string };
      };
      if (data.error) {
        throw new Error(data.error.message || 'خطأ في بروتوكول MCP.');
      }
      const txt = data.result?.content?.[0]?.text || '';
      if (data.result?.isError) {
        throw new Error(txt || 'فشل تنفيذ أداة MCP.');
      }
      setMcpLocalOutput(txt);
      hapticsService.success();
    } catch (err) {
      setMcpLocalError(err instanceof Error ? err.message : 'تعذر الاتصال بخادم MCP.');
    } finally {
      setMcpLocalLoading(false);
    }
  };

  const handleRunRemoteMcp = async () => {
    const prompt = remoteMcpPrompt.trim();
    const url = remoteMcpUrl.trim();
    if (!prompt || !url || remoteMcpLoading) return;
    hapticsService.light();
    setRemoteMcpLoading(true);
    setRemoteMcpError(null);
    setRemoteMcpResult(null);

    try {
      const res = await authFetch('/api/ai/mcp-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: remoteMcpModel,
          prompt,
          serverName: remoteMcpName.trim() || 'mizan-gemini',
          serverUrl: url,
          authToken: remoteMcpToken.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        output?: string;
        steps?: Array<{ type: string; detail: string }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تنفيذ التفاعل عبر MCP.');
      }
      setRemoteMcpResult({
        output: data.output || 'اكتمل التنفيذ بدون نص إضافي.',
        steps: data.steps || [],
      });
      hapticsService.success();
    } catch (err) {
      setRemoteMcpError(err instanceof Error ? err.message : 'فشل الاتصال بخادم MCP.');
    } finally {
      setRemoteMcpLoading(false);
    }
  };

  const primaryGroups: Array<{
    id: 'audit' | 'advisor' | 'research' | 'mcp';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    defaultTool: AiToolTab;
    members: AiToolTab[];
  }> = [
    { id: 'audit', label: 'تحليل شامل', icon: Database, defaultTool: 'audit', members: ['audit'] },
    { id: 'advisor', label: 'المستشار', icon: MessageSquareText, defaultTool: 'chat', members: ['chat', 'voice'] },
    { id: 'research', label: 'المُقرِّر والبحث', icon: Scale, defaultTool: 'decide', members: ['decide', 'search', 'docs'] },
    { id: 'mcp', label: 'MCP', icon: Plug, defaultTool: 'mcp', members: ['mcp'] },
  ];

  const [geminiKeyDraft, setGeminiKeyDraft] = useState(() => getGeminiApiKey());
  const [showKeyBox, setShowKeyBox] = useState(false);

  const activeGroup =
    primaryGroups.find((g) => g.members.includes(activeTool))?.id ?? 'audit';

  const aiModeBadge = getGeminiApiKey()
    ? 'متصل بمفتاح Gemini المباشر'
    : hasConfiguredRemoteBackend()
      ? 'متصل بخادم ميزان'
      : 'المساعد المحلي الذكي (يعمل بدون نت)';

  return (
    <div className="space-y-4 pb-4">
      <div className="rounded-2xl bg-[#0F172A]/90 border border-white/[0.08] px-4 py-3 text-xs text-[#F8FAFC] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-[#2DD4BF] truncate">{aiModeBadge}</p>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              {getGeminiApiKey()
                ? 'يعمل مباشرة عبر Gemini 3.5 Flash Lite على جهازك.'
                : isLocalApkHost() && !getApiBaseUrl()
                  ? 'المحادثة والتحليل والبحث يعملون محلياً فوراً. أضف مفتاح Gemini لردود سحابية أعمق.'
                  : 'إذا تعذر الخادم، ينتقل تلقائياً للمساعد المحلي الذكي.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowKeyBox((v) => !v)}
            className="shrink-0 min-h-[34px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.1] text-[11px] font-medium text-[#E5B869]"
          >
            {showKeyBox ? 'إخفاء' : getGeminiApiKey() ? 'تعديل المفتاح' : 'إضافة مفتاح'}
          </button>
        </div>

        {showKeyBox && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="password"
              dir="ltr"
              value={geminiKeyDraft}
              onChange={(e) => setGeminiKeyDraft(e.target.value)}
              placeholder="AIza..."
              className="flex-1 h-10 rounded-xl bg-[#0B0F14] border border-white/[0.1] px-3 text-xs font-mono text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
            />
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                const saved = setGeminiApiKey(geminiKeyDraft);
                setGeminiKeyDraft(saved);
                setShowKeyBox(false);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold shrink-0"
            >
              حفظ
            </button>
          </div>
        )}
      </div>
      {/* Studio Primary Navigation (4 Calm Categories) */}
      <div className="liquid-glass-pill p-1.5 rounded-2xl grid grid-cols-4 gap-1">
        {primaryGroups.map((g) => {
          const Icon = g.icon;
          const active = activeGroup === g.id;
          return (
            <button
              key={g.id}
              type="button"
              data-testid={`ai-tab-${g.defaultTool}`}
              onClick={() => {
                hapticsService.selection();
                if (!g.members.includes(activeTool)) {
                  setActiveTool(g.defaultTool);
                }
              }}
              className={`min-h-[46px] rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 transition-all px-1.5 whitespace-nowrap ${
                active
                  ? 'liquid-glass-active text-[#2DD4BF]'
                  : 'text-[#94A3B8] hover:text-[#CBD5E1]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{g.label}</span>
            </button>
          );
        })}
      </div>

      {/* Contextual Sub-Modes */}
      {activeGroup === 'advisor' && (
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0B0F14]/70 p-1 border border-white/[0.06]">
          {(
            [
              { id: 'chat', label: 'المستشار النصي', icon: MessageSquareText },
              { id: 'voice', label: 'محادثة صوتية حية', icon: Mic },
            ] as const
          ).map((sub) => {
            const SubIcon = sub.icon;
            const active = activeTool === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                data-testid={`ai-tab-${sub.id}`}
                onClick={() => {
                  hapticsService.selection();
                  setActiveTool(sub.id);
                }}
                className={`min-h-[38px] rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[#2DD4BF]'
                    : 'text-[#94A3B8] hover:text-[#CBD5E1]'
                }`}
              >
                <SubIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeGroup === 'research' && (
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#0B0F14]/70 p-1 border border-white/[0.06]">
          {(
            [
              { id: 'decide', label: 'المُقرِّر', icon: Scale },
              { id: 'search', label: 'بحث دلالي', icon: Search },
              { id: 'docs', label: 'الملفات', icon: FileSearch },
            ] as const
          ).map((sub) => {
            const SubIcon = sub.icon;
            const active = activeTool === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                data-testid={`ai-tab-${sub.id}`}
                onClick={() => {
                  hapticsService.selection();
                  setActiveTool(sub.id);
                }}
                className={`min-h-[38px] rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-[#E5B869]/15 border border-[#E5B869]/40 text-[#E5B869]'
                    : 'text-[#94A3B8] hover:text-[#CBD5E1]'
                }`}
              >
                <SubIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ======================================= */}
      {/* TAB 0: Holistic All-Data AI Analysis    */}
      {/* ======================================= */}
      {activeTool === 'audit' && (
        <section
          aria-label="التحليل الشامل لجميع بيانات التطبيق"
          data-testid="ai-full-audit-panel"
          className="mizan-card rounded-3xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 flex items-center justify-center text-[#2DD4BF]">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                  التحليل الشامل لكل بيانات مِيزَان
                </h2>
                <p className="text-[11px] text-[#94A3B8] tabular-nums truncate">
                  متصل بـ {comprehensiveContext.coverageStats.connectedModulesCount} مسارات ·{' '}
                  {comprehensiveContext.coverageStats.totalDataPoints} نقطة بيانات فعلية
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="run-full-audit-btn"
              disabled={auditLoading}
              onClick={() => void handleRunFullAudit()}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-l from-[#2DD4BF] to-[#0F766E] text-[#070A0E] text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50 active:scale-95 transition-all whitespace-nowrap shadow-[0_4px_20px_rgba(45,212,191,0.28)]"
            >
              {auditLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>يحلل...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{auditReport ? 'تحديث التحليل' : 'تحليل شامل'}</span>
                </>
              )}
            </button>
          </div>

          {/* Transparent Data Coverage Matrix */}
          <div className="grid grid-cols-3 gap-1.5">
            {comprehensiveContext.coverageStats.domainSummaries.map((dom) => (
              <div
                key={dom.id}
                className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-2.5 py-2 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-[#E2E8F0] truncate">
                    {dom.label}
                  </span>
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      dom.hasData ? 'bg-[#2DD4BF]' : 'bg-[#64748B]/60'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-[#94A3B8] tabular-nums truncate">
                  {dom.countLabel}
                </p>
              </div>
            ))}
          </div>

          {auditError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {auditError}
            </p>
          )}

          {auditReport ? (
            <div className="space-y-4 pt-1 border-t border-white/[0.08]">
              {/* Overall Synthesis */}
              <div className="rounded-2xl bg-[#0B0F14]/55 border border-[#2DD4BF]/25 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#2DD4BF] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>الخلاصة التنفيذية</span>
                  </span>
                  <span className="text-[11px] text-[#E5B869] font-medium">
                    {auditReport.balanceVerdict}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#E2E8F0]">
                  {auditReport.overallSynthesis}
                </p>
              </div>

              {/* Cross-Domain Correlations */}
              {auditReport.crossDomainPatterns.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                    <span>الروابط المكتشفة بين مجالاتك</span>
                  </h3>
                  <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#0B0F14]/50 border border-white/[0.07] px-3.5">
                    {auditReport.crossDomainPatterns.map((pat, idx) => (
                      <div key={idx} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F8FAFC]">
                            {pat.title}
                          </span>
                          <span className="text-[11px] text-[#2DD4BF] shrink-0">
                            {pat.domains}
                          </span>
                        </div>
                        <p className="text-[11.5px] leading-relaxed text-[#CBD5E1]">
                          {pat.insight}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Silent Blind Spots */}
              {auditReport.blindSpots.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#E5B869] flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>نقاط تستحق الانتباه بلطف</span>
                  </h3>
                  <ul className="space-y-1.5 rounded-2xl bg-[#E5B869]/[0.06] border border-[#E5B869]/20 p-3">
                    {auditReport.blindSpots.map((spot, idx) => (
                      <li key={idx} className="text-[11.5px] leading-relaxed text-[#F1F5F9]">
                        • {spot}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 7-Day Prioritized Plan */}
              {auditReport.actionPlan7Days.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                    <span>خطة الـ 7 أيام المقترحة</span>
                  </h3>
                  <div className="space-y-2">
                    {auditReport.actionPlan7Days.map((step, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-[#0B0F14]/50 border border-white/[0.07] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#E5B869]">
                            {step.domain}
                          </span>
                          <span className="text-[11px] text-[#2DD4BF]">{step.impact}</span>
                        </div>
                        <p className="text-xs text-[#F8FAFC] leading-relaxed">{step.action}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#8191A6] tabular-nums">
                عبر {auditReport.model} · تحليل {auditReport.totalDataPoints} نقطة بيانات
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0B0F14]/45 border border-white/[0.07] p-4 space-y-2">
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                يقرأ هذا المحرك جميع أقسام التطبيق معاً (الصلوات، القرآن، هرم الأهداف وجلسات التركيز، النوم والتمارين، الصحة والأعراض، الدرع، المال والأمنيات، الخزانة والكراج، والأدوات الـ 20) لاكتشاف العلاقات الخفية وبناء خطة أسبوعية متكاملة.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 1: Multi-Turn Gemini Chatbot        */}
      {/* ======================================= */}
      {activeTool === 'chat' && (
        <section className="mizan-card rounded-3xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">مستشار مِيزَان الشامل</h2>
                <p className="text-[11px] text-[#94A3B8] tabular-nums">
                  متصل بـ {comprehensiveContext.coverageStats.connectedModulesCount} مسارات و{' '}
                  {comprehensiveContext.coverageStats.totalDataPoints} نقطة بيانات
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'welcome',
                    role: 'model',
                    text: 'تم تجديد الجلسة بهدوء مع الاحتفاظ بكامل سياق مِيزَان. بماذا نبدأ الآن؟',
                    modelLabel: chatModel,
                  },
                ])
              }
              title="جلسة جديدة"
              className="h-9 px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] flex items-center gap-1"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>جديد</span>
            </button>
          </div>

          {/* Model & Thinking Selector */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setChatModel('gemini-4-hydrogen')}
              className={`min-h-[42px] rounded-xl px-2.5 text-right border transition-all ${
                chatModel === 'gemini-4-hydrogen'
                  ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#F8FAFC]'
                  : 'bg-white/[0.03] border-white/[0.07] text-[#94A3B8]'
              }`}
            >
              <p className="text-[11px] font-semibold">Gemini 4 Hydrogen</p>
              <p className="text-[11px] text-[#94A3B8]">توجيه متوازن وعميق</p>
            </button>

            <button
              type="button"
              onClick={() => setChatModel('gemini-3.1-flash-lite')}
              className={`min-h-[42px] rounded-xl px-2.5 text-right border transition-all ${
                chatModel === 'gemini-3.1-flash-lite'
                  ? 'bg-[#E5B869]/15 border-[#E5B869]/45 text-[#F8FAFC]'
                  : 'bg-white/[0.03] border-white/[0.07] text-[#94A3B8]'
              }`}
            >
              <p className="text-[11px] font-semibold">Flash Lite 3.1</p>
              <p className="text-[11px] text-[#94A3B8]">استجابة سريعة وخفيفة</p>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={includeMizanContext}
                onChange={(e) => setIncludeMizanContext(e.target.checked)}
                className="accent-[#2DD4BF]"
              />
              <span>سياق ذكي حسب سؤالك (توفير التوكنز)</span>
            </label>

            {chatModel === 'gemini-4-hydrogen' && (
              <div className="flex items-center gap-1">
                {(['LOW', 'MEDIUM', 'HIGH'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setThinkingLevel(lvl)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      thinkingLevel === lvl
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                        : 'bg-white/[0.03] border-white/[0.06] text-[#8191A6]'
                    }`}
                  >
                    {lvl === 'LOW' ? 'سريع' : lvl === 'MEDIUM' ? 'متعمق' : 'تحليلي'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable Thread */}
          <div
            ref={chatScrollRef}
            className="max-h-[300px] min-h-[200px] overflow-y-auto space-y-2.5 rounded-2xl bg-[#0B0F14]/80 border border-white/[0.06] p-3"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[#F8FAFC]'
                      : 'liquid-glass-row text-[#E2E8F0]'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'model' && m.id !== 'welcome' && (
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-[#8191A6]">
                    <span>{m.modelLabel}</span>
                    {authUid && (
                      <button
                        type="button"
                        onClick={() => handleSaveReplyToCloud(m)}
                        className="text-[#E5B869] hover:underline"
                      >
                        {savedNoteId === m.id ? '✓ حُفظ في السحابة' : 'حفظ كملاحظة'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {chatLoading && (
              <div className="flex items-center gap-2 text-xs text-[#2DD4BF] py-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>يصيغ المستشار الرد...</span>
              </div>
            )}
          </div>

          {chatError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {chatError}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[
              'تفريغ ذهني سريع',
              'خطوة واحدة الآن',
              'رتّب أولويات اليوم',
              'ملخص أسبوعي مختصر',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={chatLoading}
                onClick={() => void handleSendChat(chip)}
                className="rounded-xl bg-white/[0.04] border border-white/[0.08] hover:border-[#2DD4BF]/40 px-2.5 py-1.5 text-[11px] text-[#CBD5E1] transition-colors disabled:opacity-40"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSendChat();
                }
              }}
              placeholder="اسأل عن خطة اليوم، قرار مالي، أو ترتيب التركيز..."
              className="flex-1 min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] focus:outline-none focus:border-[#2DD4BF]/50"
            />
            <button
              type="button"
              onClick={() => void handleSendChat()}
              disabled={chatLoading || !chatInput.trim()}
              className="h-[44px] w-[44px] shrink-0 rounded-xl bg-[#2DD4BF] text-[#0B0F14] flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all"
              aria-label="إرسال"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 2: Voice Conversations (gemini-4-live) */}
      {/* ======================================= */}
      {activeTool === 'voice' && (
        <section className="mizan-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
                <Volume2 className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">حوار صوتي مباشر</h2>
                <p className="text-[11px] text-[#94A3B8]">
                  جلسة صوتية ثنائية الاتجاه عبر نموذج gemini-4-live
                </p>
              </div>
            </div>
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white/[0.04] text-[#CBD5E1]">
              {voiceStatus === 'live'
                ? 'متصل الآن'
                : voiceStatus === 'connecting'
                  ? 'جارٍ الربط...'
                  : 'جاهز'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['Zephyr', 'Kore', 'Charon', 'Fenrir', 'Puck'] as const).map((v) => (
              <button
                key={v}
                type="button"
                disabled={voiceStatus === 'live' || voiceStatus === 'connecting'}
                onClick={() => setVoiceName(v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-all disabled:opacity-50 ${
                  voiceName === v
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {/* Interactive Voice Orb */}
          <div className="flex flex-col items-center py-4 space-y-4">
            <button
              type="button"
              onClick={
                voiceStatus === 'live' || voiceStatus === 'connecting'
                  ? stopVoiceSession
                  : () => void startVoiceSession()
              }
              className={`relative h-28 w-28 rounded-full flex flex-col items-center justify-center gap-1.5 border transition-all active:scale-95 ${
                voiceStatus === 'live'
                  ? 'bg-[#2DD4BF]/20 border-[#2DD4BF] text-[#F8FAFC] shadow-[0_0_32px_rgba(45,212,191,0.28)]'
                  : voiceStatus === 'connecting'
                    ? 'bg-[#E5B869]/15 border-[#E5B869]/60 text-[#E5B869]'
                    : 'bg-[#0B0F14] border-white/15 text-[#CBD5E1] hover:border-[#2DD4BF]/50'
              }`}
            >
              {voiceStatus === 'live' ? (
                <>
                  <PhoneOff className="h-7 w-7 text-[#2DD4BF]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">إنهاء الجلسة</span>
                </>
              ) : voiceStatus === 'connecting' ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">يتم الاتصال</span>
                </>
              ) : (
                <>
                  <Mic className="h-7 w-7 text-[#2DD4BF]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">ابدأ الحديث</span>
                </>
              )}
            </button>

            {voiceStatus === 'live' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVoiceMuted((prev) => !prev)}
                  className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                    voiceMuted
                      ? 'bg-[#E5B869]/15 border-[#E5B869]/40 text-[#E5B869]'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#CBD5E1]'
                  }`}
                >
                  {voiceMuted ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>الميكروفون مكتوم</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                      <span>الميكروفون نشط</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {voiceStatus === 'live' && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={voiceTextNudge}
                onChange={(e) => setVoiceTextNudge(e.target.value)}
                placeholder="أرسل سياقاً نصياً سريعاً أثناء الجلسة..."
                className="flex-1 min-h-[40px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
              />
              <button
                type="button"
                onClick={handleSendVoiceNudge}
                className="h-[40px] px-3 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-xs font-semibold text-[#2DD4BF]"
              >
                إرسال
              </button>
            </div>
          )}

          {voiceError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {voiceError}
            </p>
          )}

          <div className="rounded-2xl bg-[#0B0F14]/75 border border-white/[0.06] p-3 max-h-[180px] overflow-y-auto space-y-2">
            <p className="text-[11px] font-semibold text-[#94A3B8]">النص الفوري للحوار:</p>
            {transcriptLines.length === 0 ? (
              <p className="text-[11px] text-[#8191A6]">
                سيظهر تفريغ صوتك وردّ المساعد هنا لحظة بلحظة عند بدء الجلسة.
              </p>
            ) : (
              transcriptLines.map((line) => (
                <div key={line.id} className="text-xs leading-relaxed">
                  <span
                    className={`font-semibold ${
                      line.speaker === 'user' ? 'text-[#2DD4BF]' : 'text-[#E5B869]'
                    }`}
                  >
                    {line.speaker === 'user' ? 'أنت: ' : 'مِيزَان: '}
                  </span>
                  <span className="text-[#E2E8F0]">{line.text}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 3: Decisions API (gemini-decision-1) */}
      {/* ======================================= */}
      {activeTool === 'decide' && (
        <section className="mizan-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 flex items-center justify-center text-[#E5B869]">
              <Scale className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">المُقرِّر والمُقيِّم المعايَر</h2>
              <p className="text-[11px] text-[#94A3B8]">
                تصنيف، تقييم، وفحص احتمالي دقيق عبر gemini-decision-1
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'noul' as const, label: 'نعم / لا' },
              { id: 'choice' as const, label: 'تصنيف فئة' },
              { id: 'score' as const, label: 'تقييم بسُلّم' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => applyDecisionPreset(mode.id)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-all ${
                  decisionType === mode.id
                    ? 'bg-[#E5B869]/15 border-[#E5B869]/50 text-[#E5B869]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-[#CBD5E1] mb-1">الموقف أو النص المراد فحصه</label>
              <textarea
                rows={3}
                value={decisionInput}
                onChange={(e) => setDecisionInput(e.target.value)}
                className="w-full rounded-xl bg-[#0B0F14] border border-white/[0.08] p-2.5 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#E5B869]/50"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#CBD5E1] mb-1">السؤال أو معيار القرار</label>
              <input
                type="text"
                value={decisionInstructions}
                onChange={(e) => setDecisionInstructions(e.target.value)}
                className="w-full min-h-[40px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#E5B869]/50"
              />
            </div>

            {decisionType === 'choice' && (
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  الفئات المتاحة (اسم_المعرف:الوصف في كل سطر)
                </label>
                <textarea
                  rows={4}
                  value={choiceKeysText}
                  onChange={(e) => setChoiceKeysText(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F14] border border-white/[0.08] p-2.5 text-[11px] text-[#CBD5E1] font-mono"
                />
              </div>
            )}

            {decisionType === 'score' && (
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  مستويات السُلّم (من الأقل إلى الأعلى — سطر لكل مستوى)
                </label>
                <textarea
                  rows={4}
                  value={scoreLevelsText}
                  onChange={(e) => setScoreLevelsText(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F14] border border-white/[0.08] p-2.5 text-xs text-[#CBD5E1]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleRunDecision()}
              disabled={decisionLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.985] transition-all"
            >
              {decisionLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جارٍ الحساب المعايَر...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>تشغيل التقييم عبر Decisions API</span>
                </>
              )}
            </button>
          </div>

          {decisionError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {decisionError}
            </p>
          )}

          {decisionResult && (
            <div className="rounded-2xl bg-[#0B0F14]/80 border border-[#2DD4BF]/30 p-4 space-y-3">
              {decisionResult.type === 'noul' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F8FAFC]">
                      النتيجة: {decisionResult.noul >= 0.5 ? 'نعم (موافق / إيجابي)' : 'لا (غير ملائم الآن)'}
                    </span>
                    <span className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
                      احتمال {(decisionResult.noul * 100).toFixed(1)}% · ثقة{' '}
                      {(decisionResult.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2DD4BF]"
                      style={{ width: `${Math.round(decisionResult.noul * 100)}%` }}
                    />
                  </div>
                </>
              )}

              {decisionResult.type === 'choice' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F8FAFC]">
                      التصنيف المختار:{' '}
                      <span className="text-[#E5B869]">
                        {DOMAIN_ARABIC_LABELS[decisionResult.choice] || decisionResult.choice}
                      </span>
                    </span>
                    <span className="text-xs text-[#2DD4BF] tabular-nums">
                      ثقة {(decisionResult.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {Object.entries(decisionResult.probabilities)
                      .sort(([, a], [, b]) => b - a)
                      .slice(0, 5)
                      .map(([key, prob]) => (
                        <div key={key} className="space-y-0.5 text-[11px]">
                          <div className="flex justify-between text-[#CBD5E1]">
                            <span>{DOMAIN_ARABIC_LABELS[key] || key}</span>
                            <span className="tabular-nums">{(prob * 100).toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#E5B869]"
                              style={{ width: `${Math.round(prob * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {decisionResult.type === 'score' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F8FAFC]">
                      الدرجة المتوقعة:{' '}
                      <span className="text-[#2DD4BF] tabular-nums">
                        {decisionResult.score.toFixed(2)} /{' '}
                        {Math.max(1, Object.keys(decisionResult.legend).length - 1)}
                      </span>
                    </span>
                    <span className="text-xs text-[#E5B869] tabular-nums">
                      ثقة {(decisionResult.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {Object.entries(decisionResult.legend).map(([idx, label]) => {
                      const prob = decisionResult.probabilities[idx] ?? 0;
                      return (
                        <div key={idx} className="space-y-0.5 text-[11px]">
                          <div className="flex justify-between gap-2 text-[#CBD5E1]">
                            <span className="truncate">{label}</span>
                            <span className="tabular-nums shrink-0">{(prob * 100).toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2DD4BF]"
                              style={{ width: `${Math.round(prob * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 4: Smart Search & Match (embedding-2) */}
      {/* ======================================= */}
      {activeTool === 'search' && (
        <section className="mizan-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
              <Layers className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">البحث الدلالي الذكي</h2>
              <p className="text-[11px] text-[#94A3B8]">
                مطابقة المعنى عبر {searchCorpus.length} عنصراً في حياتك باستخدام gemini-embedding-2
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleRunSemanticSearch();
                }
              }}
              placeholder="مثال: أين خطتي للتركيز، صيانة المركبة، أو أمنية مؤجلة؟"
              className="flex-1 min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />
            <button
              type="button"
              onClick={() => void handleRunSemanticSearch()}
              disabled={searchLoading || !searchQuery.trim()}
              className="h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45"
            >
              {searchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>مطابقة</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['أهداف التركيز الأسبوعية', 'مصاريف أو أمنيات مالية', 'صيانة وتجهيز', 'القرآن والصلاة'].map(
              (chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setSearchQuery(chip)}
                  className="px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[11px] text-[#CBD5E1] hover:border-white/15"
                >
                  {chip}
                </button>
              )
            )}
          </div>

          {searchError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {searchError}
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-2">
              {searchResults.map((res) => (
                <div
                  key={res.id}
                  className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.06] p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {res.title}
                      </span>
                      <span className="text-[11px] text-[#8191A6] shrink-0">
                        {DOMAIN_ARABIC_LABELS[res.domain] || res.domain}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-relaxed">{res.text}</p>
                  </div>
                  <span className="shrink-0 px-2 py-1 rounded-lg bg-[#2DD4BF]/12 text-[#2DD4BF] text-[11px] font-semibold tabular-nums">
                    {res.percent}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 5: Document Analyzer (gemini-4-hydrogen) */}
      {/* ======================================= */}
      {activeTool === 'docs' && (
        <section className="mizan-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 flex items-center justify-center text-[#E5B869]">
              <FileText className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">محلل المستندات والملفات</h2>
              <p className="text-[11px] text-[#94A3B8]">
                دعم PDF و Word (DOCX) و Excel (XLSX) و PowerPoint (PPTX) عبر gemini-4-hydrogen
              </p>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-[#0B0F14]/70 p-5 cursor-pointer hover:border-[#2DD4BF]/50 transition-colors">
            <Upload className="h-6 w-6 text-[#2DD4BF]" aria-hidden="true" />
            <span className="text-xs font-medium text-[#F8FAFC]">
              {docFile ? docFile.name : 'اختر ملف PDF / DOCX / XLSX / PPTX'}
            </span>
            <span className="text-[11px] text-[#8191A6]">
              {docFile
                ? `${docFile.mimeType} · ${docFile.sizeLabel}`
                : 'يلتزم التحليل بمحتوى الملف المرفوع فقط'}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.md"
              onChange={handleSelectDocument}
              className="sr-only"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'summary' as const, label: 'ملخص النقاط' },
              { id: 'extract' as const, label: 'استخراج مهام' },
              { id: 'qa' as const, label: 'سؤال عن الملف' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDocTask(t.id)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-all ${
                  docTask === t.id
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {docTask === 'qa' && (
            <input
              type="text"
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              placeholder="اكتب سؤالك المحدد حول محتوى الملف..."
              className="w-full min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />
          )}

          <button
            type="button"
            onClick={() => void handleAnalyzeDocument()}
            disabled={!docFile || docLoading}
            className="w-full min-h-[46px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.985] transition-all"
          >
            {docLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>جارٍ قراءة وتحليل المستند...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>تحليل المستند الآن</span>
              </>
            )}
          </button>

          {docError && (
            <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
              {docError}
            </p>
          )}

          {docResult && (
            <div className="rounded-2xl bg-[#0B0F14]/85 border border-white/[0.08] p-4 text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
              {docResult}
            </div>
          )}
        </section>
      )}

      {/* ======================================= */}
      {/* TAB 6: Gemini MCP Server & Client       */}
      {/* ======================================= */}
      {activeTool === 'mcp' && (
        <div className="space-y-4">
          {/* Card 1: Built-in MIZAN Gemini MCP Server */}
          <section className="mizan-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
                  <Plug className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">خادم Gemini MCP المدمج</h2>
                  <p className="text-[11px] text-[#94A3B8]">
                    بروتوكول Streamable HTTP متوافق مع Gemini CLI و Cursor و VS Code
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-[#2DD4BF]/12 text-[#2DD4BF]">
                نشط
              </span>
            </div>

            <div className="rounded-2xl bg-[#0B0F14] border border-white/[0.07] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#94A3B8]">رابط نقطة MCP</span>
                <span dir="ltr" className="text-[11px] text-[#E5B869] font-mono truncate max-w-[230px]">
                  {mcpInfo?.endpointUrl || '/mcp'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyMcp('url')}
                  className="min-h-[40px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-semibold text-[#F8FAFC] flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Copy className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                  <span>{mcpCopiedKey === 'url' ? 'تم نسخ الرابط ✓' : 'نسخ رابط MCP'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyMcp('config')}
                  className="min-h-[40px] px-3 rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-[11px] font-semibold text-[#E5B869] flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{mcpCopiedKey === 'config' ? 'تم نسخ JSON ✓' : 'نسخ إعداد العميل'}</span>
                </button>
              </div>
            </div>

            {/* Interactive tester for built-in MCP tools */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-[#CBD5E1]">
                تجربة أدوات MCP مباشرة عبر JSON-RPC 2.0
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'mizan_full_analysis', label: 'full_analysis' },
                    { id: 'gemini_ask', label: 'gemini_ask' },
                    { id: 'gemini_decide', label: 'gemini_decide' },
                    { id: 'gemini_semantic_rank', label: 'semantic_rank' },
                    { id: 'mizan_daily_brief', label: 'daily_brief' },
                  ] as const
                ).map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setMcpLocalTool(tool.id)}
                    className={`min-h-[38px] px-2.5 rounded-xl text-[11px] font-medium border transition-all ${
                      mcpLocalTool === tool.id
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                        : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={mcpLocalInput}
                  onChange={(e) => setMcpLocalInput(e.target.value)}
                  placeholder="أدخل النص أو الهدف لتمريره إلى أداة MCP..."
                  className="flex-1 min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
                />
                <button
                  type="button"
                  disabled={!mcpLocalInput.trim() || mcpLocalLoading}
                  onClick={() => void handleCallBuiltInMcp()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 active:scale-95 transition-all shrink-0"
                >
                  {mcpLocalLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>تشغيل</span>
                </button>
              </div>

              {mcpLocalError && (
                <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
                  {mcpLocalError}
                </p>
              )}

              {mcpLocalOutput && (
                <pre className="rounded-2xl bg-[#0B0F14]/90 border border-white/[0.08] p-3 text-[11px] leading-relaxed text-[#E2E8F0] whitespace-pre-wrap overflow-x-auto">
                  {mcpLocalOutput}
                </pre>
              )}
            </div>
          </section>

          {/* Card 2: Connect Gemini Interactions API to any Remote MCP Server */}
          <section className="mizan-card rounded-3xl p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 flex items-center justify-center text-[#E5B869]">
                <Globe className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  استدعاء خادم MCP خارجي عبر Gemini
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  ربط Gemini مباشرة مع أي خادم MCP عام عبر Interactions API
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={remoteMcpName}
                onChange={(e) => setRemoteMcpName(e.target.value)}
                placeholder="اسم الخادم"
                className="min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
              />
              <div className="grid grid-cols-2 gap-1">
                {(['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRemoteMcpModel(m)}
                    className={`min-h-[42px] rounded-xl text-[11px] font-semibold border px-1.5 ${
                      remoteMcpModel === m
                        ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                        : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    {m === 'gemini-3.1-flash-lite' ? 'Flash Lite' : 'Hydrogen'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setRemoteMcpName('lyfta');
                  setRemoteMcpUrl('https://api.lyftadev.com/v2/mcp');
                }}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-[11px] font-medium text-[#2DD4BF]"
              >
                Lyfta Fitness MCP
              </button>
            </div>

            <input
              type="url"
              dir="ltr"
              value={remoteMcpUrl}
              onChange={(e) => setRemoteMcpUrl(e.target.value)}
              placeholder="https://example.com/mcp"
              className="w-full min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />

            <input
              type="password"
              value={remoteMcpToken}
              onChange={(e) => setRemoteMcpToken(e.target.value)}
              placeholder="توكن Bearer للخادم البعيد (اختياري)"
              className="w-full min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />

            <textarea
              rows={2}
              value={remoteMcpPrompt}
              onChange={(e) => setRemoteMcpPrompt(e.target.value)}
              placeholder="اكتب المهمة التي ينفذها Gemini مستعيناً بأدوات خادم MCP..."
              className="w-full rounded-xl bg-[#0B0F14] border border-white/[0.08] p-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />

            <button
              type="button"
              disabled={!remoteMcpUrl.trim() || !remoteMcpPrompt.trim() || remoteMcpLoading}
              onClick={() => void handleRunRemoteMcp()}
              className="w-full min-h-[46px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.985] transition-all"
            >
              {remoteMcpLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جارٍ التفاعل مع خادم MCP...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>تنفيذ عبر Gemini + MCP</span>
                </>
              )}
            </button>

            {remoteMcpError && (
              <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
                {remoteMcpError}
              </p>
            )}

            {remoteMcpResult && (
              <div className="space-y-2.5">
                {remoteMcpResult.steps.length > 0 && (
                  <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#94A3B8]">
                      خطوات استدعاء MCP ({remoteMcpResult.steps.length})
                    </p>
                    {remoteMcpResult.steps.map((s, idx) => (
                      <div key={idx} className="text-[11px] text-[#CBD5E1] break-words">
                        <span className="text-[#2DD4BF] font-mono me-1.5">[{s.type}]</span>
                        <span>{s.detail}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-2xl bg-[#0B0F14]/90 border border-[#2DD4BF]/25 p-3.5 text-xs leading-relaxed text-[#F8FAFC] whitespace-pre-wrap">
                  {remoteMcpResult.output}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

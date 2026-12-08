/**
 * ChatDashboard — Layout orchestrator for the WhatsApp Chat UI
 *
 * Responsibilities:
 * - State management (conversations, messages, pagination cursors, UI state)
 * - Socket.IO real-time event handling
 * - API calls with cursor-based pagination
 * - Optimistic message rendering with rollback
 * - Three-column responsive layout composition
 *
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
 */

import { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import {
    getChatConversations,
    getChatMessages,
    sendChatMessage,
    sendChatTemplate,
    markChatAsRead,
    listWAPhoneNumbers,
} from '../api';
import leadsApi from '../api';
import { API_ORIGIN } from '../utils/env';
import { computeServiceWindow, metaLimitText, isMetaLimitCode } from '../utils/waDelivery';

import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import useCreditGate from '../hooks/useCreditGate';
import { ConversationSidebar, MessagePanel, ContactInfoPanel, BulkActionToolbar, TemplatePicker, NewChatDialog } from '../components/chat';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const CONVERSATIONS_PAGE_SIZE = 50;
const MESSAGES_PAGE_SIZE = 100;
const TYPING_TIMEOUT_MS = 5000;

// ---------------------------------------------------------------------------
// EmptyChatPlaceholder — small inline component (kept per task instructions)
// ---------------------------------------------------------------------------
const EmptyChatPlaceholder = memo(() => (
    <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-400 transition-colors">
        <div className="w-24 h-24 rounded-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center mb-6 shadow-sm">
            <span className="material-symbols-outlined text-[48px] opacity-30">forum</span>
        </div>
        <h3 className="text-lg font-black uppercase tracking-[0.2em] text-slate-700 dark:text-slate-200 mb-2">
            Select a Conversation
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
            Click on a lead to start chatting
        </p>
    </div>
));

// ---------------------------------------------------------------------------
// ChatDashboard — Main export
// ---------------------------------------------------------------------------
export default function ChatDashboard() {
    const { leadId: urlLeadId } = useParams();
    const navigate = useNavigate();
    const { socket, addToast } = useNotifications();
    const { user } = useAuth();

    // -----------------------------------------------------------------------
    // State: Conversations (with cursor-based pagination)
    // -----------------------------------------------------------------------
    const [conversations, setConversations] = useState([]);
    const [convCursor, setConvCursor] = useState(null);
    const [convHasMore, setConvHasMore] = useState(true);
    const [convLoading, setConvLoading] = useState(true);

    // -----------------------------------------------------------------------
    // State: Messages (with cursor-based pagination)
    // -----------------------------------------------------------------------
    const [messages, setMessages] = useState([]);
    const [msgCursor, setMsgCursor] = useState(null);
    const [msgHasMore, setMsgHasMore] = useState(true);
    const [msgLoading, setMsgLoading] = useState(false);

    // -----------------------------------------------------------------------
    // State: UI
    // -----------------------------------------------------------------------
    const [activeLeadId, setActiveLeadId] = useState(
        urlLeadId && urlLeadId !== 'null' ? urlLeadId : null
    );
    const [searchQuery, setSearchQuery] = useState('');
    const [bulkMode, setBulkMode] = useState(false);
    const [selectedLeadIds, setSelectedLeadIds] = useState(new Set());
    const [typingPerLead, setTypingPerLead] = useState({});
    const [integrationHealth, setIntegrationHealth] = useState('healthy');
    const [activeWANumber, setActiveWANumber] = useState(undefined);
    const [campaignProgress, setCampaignProgress] = useState(null);
    const [showTemplatePicker, setShowTemplatePicker] = useState(false);
    // Credit limit (mode on): templates cost money, so say why they are off instead of letting the send fail.
    const creditGate = useCreditGate();
    const openTemplatePicker = useCallback(() => {
        if (creditGate.blocked) {
            if (typeof addToast === 'function') addToast(creditGate.message, 'error', 'Credit limit reached');
            return;
        }
        setShowTemplatePicker(true);
    }, [creditGate.blocked, creditGate.message, addToast]);
    const [showNewChatDialog, setShowNewChatDialog] = useState(false);

    // -----------------------------------------------------------------------
    // State: Contact Info Panel
    // -----------------------------------------------------------------------
    const [infoPanelCollapsed, setInfoPanelCollapsed] = useState(false);

    // -----------------------------------------------------------------------
    // Helper: Calculate if 24-hour window is open
    // -----------------------------------------------------------------------
    // The server's view of the window (GET messages -> window) plus the newest inbound message in the list.
    // A lead who never wrote has a CLOSED window (only a template can open it); this used to read as "open", so
    // the composer offered free text that WhatsApp refused (131047). See utils/waDelivery.computeServiceWindow.
    const [serverWindow, setServerWindow] = useState(null);
    const [marketingLimitedUntil, setMarketingLimitedUntil] = useState(null);
    const serviceWindow = useMemo(
        () => computeServiceWindow({ serverWindow, messages }),
        [serverWindow, messages]
    );
    const windowOpen = serviceWindow.open;
    const [activeLead, setActiveLead] = useState(null);

    // Refs for timers and reconnection logic
    const typingTimers = useRef({});
    const socketReconnectRef = useRef(false);

    // -----------------------------------------------------------------------
    // Fetch lead details when activeLeadId changes (for ContactInfoPanel)
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!activeLeadId) {
            setActiveLead(null);
            return;
        }
        let cancelled = false;
        leadsApi.get(`/${activeLeadId}`)
            .then((res) => {
                if (!cancelled) {
                    setActiveLead(res.data?.data || res.data || null);
                }
            })
            .catch(() => {
                if (!cancelled) setActiveLead(null);
            });
        return () => { cancelled = true; };
    }, [activeLeadId]);

    // -----------------------------------------------------------------------
    // Handle adding a note via ContactInfoPanel
    // -----------------------------------------------------------------------
    const handleAddNote = useCallback(async (noteText) => {
        if (!activeLeadId || !noteText.trim()) return;
        try {
            const API_BASE = API_ORIGIN;
            const res = await fetch(`${API_BASE}/api/chat/${activeLeadId}/note`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ content: noteText }),
            });
            const data = await res.json();
            if (data.data) {
                setMessages((prev) => [...prev, data.data]);
            }
        } catch {
            // Note save failed — silent fail
        }
    }, [activeLeadId]);

    // -----------------------------------------------------------------------
    // Sync URL param → active lead
    // -----------------------------------------------------------------------
    useEffect(() => {
        const sanitizedId = urlLeadId && urlLeadId !== 'null' ? urlLeadId : null;
        setActiveLeadId(sanitizedId);
    }, [urlLeadId]);

    // -----------------------------------------------------------------------
    // Load WhatsApp phone numbers on mount
    // -----------------------------------------------------------------------
    useEffect(() => {
        listWAPhoneNumbers()
            .then((res) => {
                const numbers = res.data?.data || [];
                const defaultNum = numbers.find((n) => n.isDefault) || numbers[0];
                setActiveWANumber(defaultNum || null);
            })
            .catch(() => setActiveWANumber(null));
    }, []);

    // -----------------------------------------------------------------------
    // API: Fetch conversations (cursor-based pagination)
    // -----------------------------------------------------------------------
    const fetchConversations = useCallback(
        async (cursor = null, append = false) => {
            try {
                if (!append) setConvLoading(true);

                const res = await getChatConversations(cursor);
                const data = res.data;

                // Support both paginated response shape and flat array (backward compat)
                let items, nextCursor, hasMore;
                if (data && data.data && Array.isArray(data.data)) {
                    items = data.data;
                    nextCursor = data.nextCursor || null;
                    hasMore = data.hasMore !== undefined ? data.hasMore : false;
                } else if (Array.isArray(data)) {
                    items = data;
                    nextCursor = null;
                    hasMore = false;
                } else {
                    items = [];
                    nextCursor = null;
                    hasMore = false;
                }

                if (append) {
                    setConversations((prev) => [...prev, ...items]);
                } else {
                    setConversations(items);
                }
                setConvCursor(nextCursor);
                setConvHasMore(hasMore);
            } catch {
                // Keep existing data on error
            } finally {
                setConvLoading(false);
            }
        },
        [user]
    );

    // Initial conversation load
    useEffect(() => {
        fetchConversations();
    }, [fetchConversations]);

    // Load more conversations (infinite scroll)
    const handleLoadMoreConversations = useCallback(() => {
        if (convHasMore && !convLoading && convCursor) {
            fetchConversations(convCursor, true);
        }
    }, [convHasMore, convLoading, convCursor, fetchConversations]);

    // -----------------------------------------------------------------------
    // API: Fetch messages (cursor-based pagination)
    // -----------------------------------------------------------------------
    const fetchMessages = useCallback(
        async (leadId, cursor = null, prepend = false) => {
            if (!leadId) return;
            try {
                setMsgLoading(true);
                const res = await getChatMessages(leadId, cursor);
                const data = res.data;

                let items, nextCursor, hasMore;
                if (data && data.data && Array.isArray(data.data)) {
                    items = data.data;
                    nextCursor = data.nextCursor || null;
                    hasMore = data.hasMore !== undefined ? data.hasMore : false;
                } else if (Array.isArray(data)) {
                    items = data;
                    nextCursor = null;
                    hasMore = false;
                } else {
                    items = [];
                    nextCursor = null;
                    hasMore = false;
                }

                if (prepend) {
                    setMessages((prev) => [...items, ...prev]);
                } else {
                    setMessages(items);
                    setServerWindow(data?.window || null);
                    setMarketingLimitedUntil(data?.marketing?.limitedUntil || null);
                }
                setMsgCursor(nextCursor);
                setMsgHasMore(hasMore);
            } catch {
                // Keep existing messages on error
            } finally {
                setMsgLoading(false);
            }
        },
        []
    );

    // Fetch messages when active lead changes
    useEffect(() => {
        if (activeLeadId) {
            setMessages([]);
            setMsgCursor(null);
            setMsgHasMore(true);
            fetchMessages(activeLeadId);
            markChatAsRead(activeLeadId).catch(() => {});
        } else {
            setMessages([]);
            setMsgCursor(null);
            setMsgHasMore(true);
        }
    }, [activeLeadId, fetchMessages]);

    // Load older messages on scroll-up
    const handleLoadOlderMessages = useCallback(() => {
        if (msgHasMore && !msgLoading && activeLeadId) {
            fetchMessages(activeLeadId, msgCursor, true);
        }
    }, [msgHasMore, msgLoading, activeLeadId, msgCursor, fetchMessages]);

    // -----------------------------------------------------------------------
    // API: Send message (optimistic rendering + rollback)
    // -----------------------------------------------------------------------
    const handleSendMessage = useCallback(
        async (text) => {
            if (!text.trim() || !activeLeadId) return;

            const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
            const optimisticMsg = {
                _id: tempId,
                tempId,
                leadId: activeLeadId,
                content: text,
                sender: 'agent',
                messageType: 'text',
                createdAt: new Date().toISOString(),
                deliveryStatus: null,
            };

            setMessages((prev) => [...prev, optimisticMsg]);

            try {
                const res = await sendChatMessage(activeLeadId, { message: text });
                const savedMsg = res.data?.data;

                if (savedMsg) {
                    setMessages((prev) => {
                        // If socket already replaced our temp msg, just deduplicate
                        const hasReal = prev.some((m) => m._id === savedMsg._id);
                        if (hasReal) {
                            // Remove the temp message if it still exists
                            return prev.filter((m) => m._id !== tempId);
                        }
                        // Normal case: replace temp with real
                        return prev.map((m) => (m._id === tempId ? savedMsg : m));
                    });
                }
                // Refresh sidebar to show latest message preview
                fetchConversations();
            } catch {
                // Rollback: remove optimistic message
                setMessages((prev) => prev.filter((m) => m._id !== tempId));
            }
        },
        [activeLeadId, fetchConversations]
    );

    // -----------------------------------------------------------------------
    // API: Send template (optimistic pattern)
    // -----------------------------------------------------------------------
    const handleSendTemplate = useCallback(
        async (templateName) => {
            if (!templateName || !activeLeadId) return;

            const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
            const optimisticMsg = {
                _id: tempId,
                tempId,
                leadId: activeLeadId,
                content: `Template: ${templateName}`,
                sender: 'agent',
                messageType: 'template',
                templateName,
                createdAt: new Date().toISOString(),
                deliveryStatus: null,
            };

            setMessages((prev) => [...prev, optimisticMsg]);

            try {
                // Use the REAL template endpoint (/send-template) — NOT /send.
                // Sending a template as plain text ("[Template: X]") fails Meta's
                // rules and shows as a failed message.
                const res = await sendChatTemplate(activeLeadId, { templateName });
                const savedMsg = res.data?.data;

                if (savedMsg) {
                    setMessages((prev) => {
                        const hasReal = prev.some((m) => m._id === savedMsg._id);
                        if (hasReal) {
                            return prev.filter((m) => m._id !== tempId);
                        }
                        return prev.map((m) => (m._id === tempId ? savedMsg : m));
                    });
                }
                // 202 SEND_UNCONFIRMED: Meta didn't answer in time; the message may
                // still arrive. Tell the owner not to re-send straight away.
                if (res.data?.unconfirmed && typeof addToast === 'function') {
                    addToast('WhatsApp has not confirmed yet. Check in a minute before sending again.', 'info', 'Sending…');
                }
                fetchConversations();
            } catch (err) {
                // Keep the bubble as failed with the server's readable reason.
                const data = err?.response?.data || {};
                const error = data.error || (err?.response
                    ? 'Failed to send template'
                    : 'Could not reach the server. Check your connection and try again.');
                const errorCode = data.errorCode;
                // Meta's per-user marketing cap (131049): say so, and when the next attempt is possible. The server
                // sends nextAllowedAt; nothing is blocked on our side, a manual send always goes to Meta.
                if (data.metaLimited || isMetaLimitCode(errorCode)) {
                    const text = metaLimitText(data.nextAllowedAt || marketingLimitedUntil);
                    setMessages((prev) => prev.map((m) => (
                        m._id === tempId ? { ...m, deliveryStatus: 'failed', deliveryError: text, deliveryErrorCode: String(errorCode || 131049) } : m
                    )));
                    if (typeof addToast === 'function') addToast(`${text} (code ${errorCode || 131049})`, 'error', 'Template not sent');
                    return;
                }
                setMessages((prev) => prev.map((m) => (
                    m._id === tempId ? { ...m, deliveryStatus: 'failed', deliveryError: error } : m
                )));
                if (typeof addToast === 'function') {
                    addToast(`${error}${errorCode ? ` (code ${errorCode})` : ''}`, 'error', 'Template not sent');
                }
            }
        },
        [activeLeadId, fetchConversations, addToast, marketingLimitedUntil]
    );

    // -----------------------------------------------------------------------
    // API: Send media
    // -----------------------------------------------------------------------
    const handleSendMedia = useCallback(
        async (file) => {
            if (!file || !activeLeadId) return;

            const API_BASE = API_ORIGIN;

            const formData = new FormData();
            formData.append('file', file);

            try {
                const res = await fetch(`${API_BASE}/api/chat/${activeLeadId}/send-media`, {
                    method: 'POST',
                    body: formData,
                    credentials: 'include',
                });
                const data = await res.json();
                if (data.data) {
                    setMessages((prev) => [...prev, data.data]);
                }
                fetchConversations();
            } catch {
                // Media upload failed — silent fail (toast can be added later)
            }
        },
        [activeLeadId, fetchConversations]
    );

    // -----------------------------------------------------------------------
    // Socket.IO event handlers
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!socket) return;

        // Join active lead room
        if (activeLeadId) {
            socket.emit('join_lead', activeLeadId);
        }

        // --- new_chat_message ---
        const handleNewMessage = (payload) => {
            if (!payload) return;

            // Update messages if it's the active conversation (deduplicate)
            if (payload.leadId === activeLeadId) {
                setMessages((prev) => {
                    // Deduplicate by _id (already exists from API response)
                    if (payload._id && prev.some((m) => m._id === payload._id)) {
                        return prev;
                    }
                    // Deduplicate by wamid (same WhatsApp message ID)
                    if (payload.wamid && prev.some((m) => m.wamid === payload.wamid)) {
                        return prev;
                    }
                    // Replace a matching optimistic (temp_) message with the real one.
                    // Match on templateName for templates (content differs: the optimistic
                    // row shows "[Template: X]" while the saved row shows "Template: X"),
                    // else on content. Prevents both a stray duplicate AND a leftover temp.
                    const matchingOptimistic = prev.find((m) => {
                        if (!m._id?.startsWith?.('temp_')) return false;
                        if (payload.messageType === 'template' || m.messageType === 'template') {
                            return !!payload.templateName && m.templateName === payload.templateName;
                        }
                        return m.content === payload.content &&
                            (payload.sender === 'system' || payload.sender === 'agent' || payload._fromSendAPI);
                    });
                    if (matchingOptimistic) {
                        return prev.map((m) =>
                            m._id === matchingOptimistic._id ? { ...payload, _fromSendAPI: undefined } : m
                        );
                    }
                    return [...prev, payload];
                });
                markChatAsRead(activeLeadId).catch(() => {});
            }

            // Update sidebar: move conversation to top, update preview
            setConversations((prev) => {
                const idx = prev.findIndex(
                    (c) => (c.lead?.id || c.lead?._id) === payload.leadId
                );
                if (idx === -1) {
                    // New conversation not in list — refetch
                    fetchConversations();
                    return prev;
                }
                const updated = [...prev];
                const conv = { ...updated[idx] };
                conv.latestMessage = {
                    content: payload.content,
                    createdAt: payload.createdAt,
                };
                // Increment unread if not active
                if (payload.leadId !== activeLeadId) {
                    conv.unreadCount = (conv.unreadCount || 0) + 1;
                }
                updated.splice(idx, 1);
                updated.unshift(conv);
                return updated;
            });
        };

        // --- delivery_status_update ---
        const handleDeliveryStatus = (payload) => {
            if (!payload || !payload.wamid) return;
            setMessages((prev) =>
                prev.map((m) =>
                    // A send that timed out (202 unconfirmed) has no wamid yet: the
                    // webhook confirmation names its ChatMessage _id (messageId).
                    m.wamid === payload.wamid || (payload.messageId && !m.wamid && m._id === payload.messageId)
                        // Carry deliveryError too, so a failed send explains itself
                        // instead of showing only a red tick.
                        ? {
                            ...m,
                            wamid: m.wamid || payload.wamid,
                            deliveryStatus: payload.deliveryStatus,
                            deliveryError: payload.deliveryError || m.deliveryError,
                            ...(payload.messageId ? { sendState: null } : {}),
                        }
                        : m
                )
            );
        };

        // --- typing_indicator ---
        const handleTyping = (payload) => {
            if (!payload || !payload.leadId) return;
            setTypingPerLead((prev) => ({ ...prev, [payload.leadId]: true }));

            // Auto-clear after 5s
            if (typingTimers.current[payload.leadId]) {
                clearTimeout(typingTimers.current[payload.leadId]);
            }
            typingTimers.current[payload.leadId] = setTimeout(() => {
                setTypingPerLead((prev) => ({ ...prev, [payload.leadId]: false }));
            }, TYPING_TIMEOUT_MS);
        };

        // --- campaign_progress ---
        const handleCampaignProgress = (payload) => {
            if (!payload) return;
            setCampaignProgress(payload);
        };

        // --- integration_health ---
        const handleIntegrationHealth = (payload) => {
            if (!payload) return;
            setIntegrationHealth(payload.status || 'healthy');
        };

        // --- Auto-reconnect: re-join lead room ---
        const handleReconnect = () => {
            if (activeLeadId) {
                socket.emit('join_lead', activeLeadId);
            }
        };

        socket.on('new_chat_message', handleNewMessage);
        socket.on('delivery_status_update', handleDeliveryStatus);
        // Also listen for legacy event name
        socket.on('whatsapp_update', handleDeliveryStatus);
        socket.on('typing_indicator', handleTyping);
        socket.on('campaign_progress', handleCampaignProgress);
        socket.on('integration_health', handleIntegrationHealth);
        socket.on('connect', handleReconnect);

        return () => {
            socket.off('new_chat_message', handleNewMessage);
            socket.off('delivery_status_update', handleDeliveryStatus);
            socket.off('whatsapp_update', handleDeliveryStatus);
            socket.off('typing_indicator', handleTyping);
            socket.off('campaign_progress', handleCampaignProgress);
            socket.off('integration_health', handleIntegrationHealth);
            socket.off('connect', handleReconnect);
        };
    }, [socket, activeLeadId, fetchConversations]);

    // -----------------------------------------------------------------------
    // Navigation: Select a lead
    // -----------------------------------------------------------------------
    const handleSelectLead = useCallback(
        (id) => {
            setActiveLeadId(id);
            if (id) {
                navigate(`/chat/whatsapp/${id}`);
            } else {
                navigate('/chat/whatsapp');
            }
            // Clear unread for selected
            if (id) {
                setConversations((prev) =>
                    prev.map((c) =>
                        (c.lead?.id || c.lead?._id) === id
                            ? { ...c, unreadCount: 0 }
                            : c
                    )
                );
            }
        },
        [navigate]
    );

    // -----------------------------------------------------------------------
    // Bulk mode handlers
    // -----------------------------------------------------------------------
    const handleToggleBulkMode = useCallback(() => {
        setBulkMode((prev) => !prev);
        if (bulkMode) setSelectedLeadIds(new Set()); // exiting: clear selection
    }, [bulkMode]);

    const handleToggleSelect = useCallback((leadId) => {
        setSelectedLeadIds((prev) => {
            const next = new Set(prev);
            if (next.has(leadId)) {
                next.delete(leadId);
            } else {
                next.add(leadId);
            }
            return next;
        });
    }, []);

    // -----------------------------------------------------------------------
    // Bulk send template (bulk-send API endpoint)
    // -----------------------------------------------------------------------
    const handleBulkSendTemplate = useCallback(async (templateName) => {
        if (!templateName || selectedLeadIds.size === 0) return;
        try {
            const API_BASE = API_ORIGIN;
            const res = await fetch(`${API_BASE}/api/chat/bulk-send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ leadIds: Array.from(selectedLeadIds), templateName }),
            });
            const data = await res.json();
            if (!res.ok) {
                // Was silent: a refused bulk send (for example the credit limit) looked like nothing happened.
                if (typeof addToast === 'function') addToast(data.error || 'Could not start the bulk send.', 'error', 'Bulk send not started');
                return;
            }
            if (data.campaignId) {
                // Campaign started — progress will come via Socket.IO
                setCampaignProgress({ campaignId: data.campaignId, total: selectedLeadIds.size, queued: selectedLeadIds.size, completed: 0, failed: 0 });
            }
            // Exit bulk mode
            setBulkMode(false);
            setSelectedLeadIds(new Set());
        } catch {
            if (typeof addToast === 'function') addToast('Could not reach the server. Check your connection and try again.', 'error', 'Bulk send not started');
        }
    }, [selectedLeadIds, addToast]);

    // -----------------------------------------------------------------------
    // Derived state
    // -----------------------------------------------------------------------
    const activeConv = conversations.find(
        (c) => (c.lead?.id || c.lead?._id) === activeLeadId
    );
    const activeLeadName = activeConv
        ? activeConv.lead?.first_name || activeConv.lead?.last_name
            ? `${activeConv.lead.first_name || ''} ${activeConv.lead.last_name || ''}`.trim()
            : activeConv.lead?.phone_number
        : null;

    const isTypingActive = activeLeadId ? !!typingPerLead[activeLeadId] : false;

    // -----------------------------------------------------------------------
    // Render: Three-column layout
    // -----------------------------------------------------------------------
    return (
        <div className="flex flex-col h-[calc(100vh-100px)] sm:h-[calc(100vh-120px)] overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] shadow-sm">
            {creditGate.blocked && (
                <div role="alert" data-testid="credit-limit-banner" className="px-4 py-2 bg-red-50 border-b border-red-200 text-sm font-semibold text-red-800">
                    {creditGate.message} Templates and new conversations are paused.
                </div>
            )}
            {/* Integration health banners */}
            {integrationHealth === 'degraded' && (
                <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-sm text-amber-800">
                    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.168 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                    </svg>
                    <span>WhatsApp connection issues detected. Some messages may be delayed.</span>
                </div>
            )}
            {integrationHealth === 'disconnected' && (
                <div className="px-4 py-2 bg-red-50 border-b border-red-200 flex items-center gap-2 text-sm text-red-800">
                    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd" />
                    </svg>
                    <span>WhatsApp disconnected.</span>
                    <a href="/whatsapp-setup" className="font-medium underline ml-1">Reconnect →</a>
                </div>
            )}

            {/* WhatsApp Connection Status Bar */}
            {activeWANumber !== undefined && (
                <div className="px-4 py-2 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between">
                    {activeWANumber ? (
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {activeWANumber.displayPhoneNumber || activeWANumber.display_phone_number || 'Connected'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                                {activeWANumber.verifiedName || activeWANumber.verified_name || ''}
                            </span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-slate-400" />
                            <span className="text-xs text-slate-500">No WhatsApp number connected</span>
                        </div>
                    )}
                    <a
                        href="/whatsapp-setup"
                        className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline uppercase tracking-wider"
                    >
                        {activeWANumber ? '⚙ Manage' : '+ Connect'}
                    </a>
                </div>
            )}

            {/* Main three-column layout */}
            <div className="flex flex-1 min-h-0">
            {/* LEFT: ConversationSidebar — 320px desktop, full width mobile */}
            <div
                className={`
                    w-full md:w-[320px] md:flex-shrink-0
                    ${activeLeadId ? 'hidden md:flex' : 'flex'}
                `}
            >
                <ConversationSidebar
                    conversations={conversations}
                    activeLeadId={activeLeadId}
                    onSelect={handleSelectLead}
                    loading={convLoading}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    bulkMode={bulkMode}
                    selectedLeadIds={selectedLeadIds}
                    onToggleBulkMode={handleToggleBulkMode}
                    onToggleSelect={handleToggleSelect}
                    onLoadMore={handleLoadMoreConversations}
                    hasMore={convHasMore}
                    integrationHealth={integrationHealth}
                    onNewChat={() => setShowNewChatDialog(true)}
                />
            </div>

            {/* CENTER: MessagePanel — flex-1 */}
            <div
                className={`
                    flex-1 min-w-0 flex flex-col
                    ${!activeLeadId ? 'hidden md:flex' : 'flex'}
                `}
            >
                {activeLeadId ? (
                    <>
                        {/* Mobile back button */}
                        <div className="md:hidden border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] p-2">
                            <button
                                onClick={() => handleSelectLead(null)}
                                className="flex items-center gap-2 text-slate-500 hover:text-primary transition-colors"
                            >
                                <span className="material-symbols-outlined">arrow_back</span>
                                <span className="text-[10px] font-black uppercase tracking-[0.15em]">
                                    Conversations
                                </span>
                            </button>
                        </div>

                        <MessagePanel
                            leadId={activeLeadId}
                            leadName={activeLeadName}
                            messages={messages}
                            typingActive={isTypingActive}
                            onSendMessage={handleSendMessage}
                            onSendTemplate={openTemplatePicker}
                            onSendMedia={handleSendMedia}
                            onLoadOlderMessages={handleLoadOlderMessages}
                            hasOlderMessages={msgHasMore}
                            loadingOlder={msgLoading}
                            windowOpen={windowOpen}
                            windowClosesAt={serviceWindow.closesAt}
                            marketingLimitedUntil={marketingLimitedUntil}
                        />
                    </>
                ) : (
                    <EmptyChatPlaceholder />
                )}
            </div>

            {/* RIGHT: ContactInfoPanel */}
            {activeLeadId && (
                <div className="hidden lg:flex flex-shrink-0">
                    <ContactInfoPanel
                        lead={activeLead}
                        onAddNote={handleAddNote}
                        onNavigateToProfile={() => navigate(`/crm/${activeLeadId}`)}
                        collapsed={infoPanelCollapsed}
                        onToggleCollapse={() => setInfoPanelCollapsed((prev) => !prev)}
                    />
                </div>
            )}
            </div>

            {/* Bulk action toolbar */}
            {bulkMode && (
                <BulkActionToolbar
                    selectedCount={selectedLeadIds.size}
                    selectedLeadIds={selectedLeadIds}
                    onSendTemplate={openTemplatePicker}
                    disabledReason={creditGate.blocked ? creditGate.message : ''}
                    campaignProgress={campaignProgress}
                    onDeselectAll={() => setSelectedLeadIds(new Set())}
                />
            )}

            {/* Template picker modal (used for both individual send and bulk send) */}
            <TemplatePicker
                open={showTemplatePicker}
                onClose={() => setShowTemplatePicker(false)}
                onSelectTemplate={(name) => {
                    setShowTemplatePicker(false);
                    if (bulkMode && selectedLeadIds.size > 0) {
                        handleBulkSendTemplate(name);
                    } else if (activeLeadId) {
                        handleSendTemplate(name);
                    }
                }}
            />

            {/* New conversation dialog */}
            <NewChatDialog
                open={showNewChatDialog}
                onClose={() => setShowNewChatDialog(false)}
                onSuccess={(leadId) => {
                    setShowNewChatDialog(false);
                    // Navigate to the new conversation
                    navigate(`/chat/whatsapp/${leadId}`);
                    // Refresh conversation list
                    fetchConversations();
                }}
            />
        </div>
    );
}

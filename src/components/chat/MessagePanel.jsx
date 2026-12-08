/**
 * MessagePanel — WhatsApp-style chat message panel
 *
 * Renders message list with tail grouping, typing indicator,
 * paginated scroll-up loading, optimistic message rendering,
 * and a MediaViewer overlay for image clicks.
 *
 * Requirements: 1.6, 8.1, 8.2, 15.4
 *
 * Props:
 *   leadId: string
 *   leadName: string
 *   messages: array of ChatMessage objects
 *   typingActive: boolean
 *   onSendMessage: (text) => void
 *   onSendTemplate: (templateName) => void
 *   onSendMedia: (file) => void
 *   onLoadOlderMessages: () => void
 *   hasOlderMessages: boolean
 *   loadingOlder: boolean
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import MessageBubble from './MessageBubble';
import TypingIndicator from './TypingIndicator';
import MessageInputBar from './MessageInputBar';
import MediaViewer from './MediaViewer';
import { computeTails } from './utils/messageGrouping';
import { metaLimitText, formatWaitHinglish } from '../../utils/waDelivery';

const MessagePanel = ({
  leadId,
  leadName,
  messages = [],
  typingActive = false,
  onSendMessage,
  onSendTemplate,
  onSendMedia,
  onLoadOlderMessages,
  hasOlderMessages = false,
  loadingOlder = false,
  windowOpen = true, // 24-hour window status (utils/waDelivery.computeServiceWindow)
  windowClosesAt = null, // when the open window closes (Date | ISO string)
  marketingLimitedUntil = null, // Meta 131049: marketing templates to this lead are limited until then
}) => {
  const scrollContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [mediaViewerUrl, setMediaViewerUrl] = useState(null);
  const prevMessagesLengthRef = useRef(messages.length);

  // Compute tail grouping for messages
  const tails = computeTails(messages);

  // Check if user is near the bottom of the scroll container
  const checkIfAtBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const threshold = 100; // px from bottom to consider "at bottom"
    const atBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
    setIsAtBottom(atBottom);
  }, []);

  // Auto-scroll to bottom on new messages (only if user was already at bottom)
  useEffect(() => {
    if (messages.length > prevMessagesLengthRef.current && isAtBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages.length, isAtBottom]);

  // Scroll to bottom on initial mount or lead change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    setIsAtBottom(true);
  }, [leadId]);

  // Scroll event handler for detecting scroll-to-top (load older) and bottom tracking
  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    checkIfAtBottom();

    // Detect scroll to top → load older messages
    if (container.scrollTop <= 50 && hasOlderMessages && !loadingOlder) {
      onLoadOlderMessages();
    }
  }, [checkIfAtBottom, hasOlderMessages, loadingOlder, onLoadOlderMessages]);

  // Handle media click (open MediaViewer)
  const handleMediaClick = useCallback((url) => {
    setMediaViewerUrl(url);
  }, []);

  // Close media viewer
  const handleCloseMediaViewer = useCallback(() => {
    setMediaViewerUrl(null);
  }, []);

  const closesInMs = windowOpen && windowClosesAt ? new Date(windowClosesAt).getTime() - Date.now() : null;
  const metaLimited = !!marketingLimitedUntil && new Date(marketingLimitedUntil).getTime() > Date.now();

  return (
    <div className="flex flex-col h-full relative">
      {/* Message scroll area with WhatsApp-style background */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto bg-[#ECE5DD] dark:bg-[#0B141A] py-4"
      >
        {/* Loading older messages indicator */}
        {loadingOlder && (
          <div className="flex justify-center py-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-800/80 shadow-sm text-xs text-slate-500 dark:text-slate-400">
              <svg
                className="w-4 h-4 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              Loading...
            </div>
          </div>
        )}

        {/* Messages */}
        {messages.map((message, index) => (
          <MessageBubble
            key={message._id || message.tempId || index}
            message={message}
            metaLimitedUntil={marketingLimitedUntil}
            showTail={tails[index]}
            onMediaClick={handleMediaClick}
          />
        ))}

        {/* Typing indicator */}
        <TypingIndicator visible={typingActive} />

        {/* Anchor for auto-scroll */}
        <div ref={bottomRef} />
      </div>

      {/* 24-hour window OPEN: free text is allowed and is not subject to Meta's marketing limit, so suggest it */}
      {windowOpen && leadId && closesInMs !== null && (
        <div data-testid="window-open-banner" className="bg-green-50 dark:bg-green-900/20 border-t border-green-200 dark:border-green-800 px-4 py-2">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-green-600 dark:text-green-400 text-xl flex-shrink-0">chat</span>
            <p className="flex-1 min-w-0 text-xs text-green-800 dark:text-green-300">
              <span className="font-semibold">24-hour window khuli hai ({formatWaitHinglish(closesInMs)} baad band hogi).</span>{' '}
              Free text bhejiye: ye marketing template nahi hai, to Meta ki limit (131049) lagti nahi. Template ki zaroorat nahi.
            </p>
          </div>
        </div>
      )}

      {/* 24-hour window closed banner */}
      {!windowOpen && leadId && (
        <div data-testid="window-closed-banner" className="bg-amber-50 dark:bg-amber-900/20 border-t border-amber-200 dark:border-amber-800 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-xl flex-shrink-0">schedule</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                24-hour reply window closed: only templates can be sent
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                Free text WhatsApp par nahi jayega. Approved template bhejiye; lead reply kare to text phir khul jayega.
              </p>
              {metaLimited && (
                <p data-testid="meta-limit-note" className="text-xs text-amber-800 dark:text-amber-200 mt-0.5">
                  {metaLimitText(marketingLimitedUntil)}
                </p>
              )}
            </div>
            <button
              onClick={onSendTemplate}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition-colors flex-shrink-0"
            >
              <span className="material-symbols-outlined text-sm">description</span>
              Send Template
            </button>
          </div>
        </div>
      )}

      {/* Message input bar */}
      <MessageInputBar
        onSendMessage={onSendMessage}
        onSendMedia={onSendMedia}
        onOpenTemplatePicker={onSendTemplate}
        disabled={!leadId}
        windowOpen={windowOpen}
      />

      {/* Media viewer overlay */}
      {mediaViewerUrl && (
        <MediaViewer imageUrl={mediaViewerUrl} onClose={handleCloseMediaViewer} />
      )}
    </div>
  );
};

export default MessagePanel;

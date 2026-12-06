import React, { useState } from "react";
import { createPortal } from "react-dom";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  inviteLink: string;
}

const InviteModal: React.FC<InviteModalProps> = ({
  open,
  onClose,
  inviteLink,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  // Optional public address (e.g. a Tailscale URL) shown instead of localhost in invite links
  const publicUrl = process.env.NEXT_PUBLIC_PUBLIC_URL;
  const displayInviteLink = publicUrl
    ? inviteLink.replace(/^http:\/\/localhost(?::\d+)?\//, publicUrl.replace(/\/?$/, "/"))
    : inviteLink;

  // Use portal to render modal at the document body level
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xs mx-auto rounded-xl bg-[#181a20] p-3 sm:p-4 shadow-[0_4px_24px_0_rgba(0,255,255,0.10)] border border-cyan-900/40 flex flex-col items-center animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="absolute right-2 top-2 rounded-full p-1 text-cyan-200 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          onClick={onClose}
          aria-label="Kapat"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
        <div className="mb-2 flex flex-col items-center">
          <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-cyan-900/20">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="h-5 w-5 text-cyan-300"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 20.25v-1.5A2.25 2.25 0 016.75 16.5h4.5"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18 16.5v6m3-3h-6"
              />
            </svg>
          </div>
          <h2 className="text-base font-bold text-white text-center">
            Sunucuya Davet Et
          </h2>
        </div>
        <div className="mb-3 w-full rounded-lg bg-cyan-900/10 px-3 py-2 text-center text-xs text-cyan-100">
          Arkadaşlarını sunucuya davet etmek için bu bağlantıyı paylaşabilirsin.
        </div>
        <div className="flex w-full flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2 rounded-lg bg-[#23272f] px-2 py-1.5">
          <input
            type="text"
            value={displayInviteLink}
            readOnly
            className="flex-1 bg-transparent text-xs text-white outline-none select-all py-1.5 sm:py-0"
            onFocus={(e) => e.target.select()}
          />
          <button
            className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 transition whitespace-nowrap flex items-center justify-center min-w-[60px]"
            onClick={async () => {
              await navigator.clipboard.writeText(displayInviteLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            {copied ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="h-4 w-4 text-emerald-300"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
            ) : (
              "Kopyala"
            )}
          </button>
        </div>
      </div>
    </div>,
    typeof window !== "undefined" && document.body
      ? document.body
      : document.createElement("div"),
  );
};

export default InviteModal;

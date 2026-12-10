import { useState } from "react";
import { Check, Copy, ExternalLink, KeyRound } from "lucide-react";

interface ShareCardProps {
  vaultTitle: string;
  trusteeName: string;
  trusteeEmail: string;
  shareIndex: number;
  thresholdM: number;
  totalSharesN: number;
  shareString: string;
  unlockUrl: string;
}

export function ShareCard({
  vaultTitle,
  trusteeName,
  trusteeEmail,
  shareIndex,
  thresholdM,
  totalSharesN,
  shareString,
  unlockUrl,
}: ShareCardProps) {
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(value);
    setter(true);
    setTimeout(() => setter(false), 1800);
  };

  return (
    <div className="print-only-cards gbh-surface rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 border-b border-[#c59b57]/35 pb-3">
        <div>
          <div className="flex items-center gap-2 font-futura text-[10px] font-bold uppercase tracking-[0.2em] text-[#8c6b3b]">
            <KeyRound className="w-3.5 h-3.5 text-[#6d1f32]" />
            Crossed Keys Card #{shareIndex} of {totalSharesN}
          </div>
          <h3 className="font-serif-display text-2xl font-bold text-[#6d1f32] mt-1">{trusteeName}</h3>
          <p className="text-xs text-[#6d4f54]">{trusteeEmail}</p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#f4e0de] border border-[#c59b57]/60 text-xs font-semibold text-[#6d1f32]">
          Threshold: {thresholdM} of {totalSharesN}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#4a524d]">
            Recovery Key for &ldquo;{vaultTitle}&rdquo;
          </span>
          <button
            type="button"
            onClick={() => copyText(shareString, setCopiedShare)}
            className="no-print inline-flex items-center gap-1 text-xs font-medium text-[#2f5d50] hover:underline cursor-pointer"
          >
            {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedShare ? "Copied" : "Copy key"}
          </button>
        </div>
        <div className="font-mono-code text-xs bg-[#faf8f4] border border-[#e6e1d6] rounded-lg p-3 break-all select-all text-[#1f2421]">
          {shareString}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#4a524d]">
            Trustee Unlock Link (active only after switch triggers)
          </span>
          <div className="no-print flex items-center gap-3">
            <button
              type="button"
              onClick={() => copyText(unlockUrl, setCopiedLink)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2f5d50] hover:underline cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? "Copied" : "Copy link"}
            </button>
            <a
              href={unlockUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#555d58] hover:underline"
            >
              Open <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
        <div className="font-mono-code text-[11px] bg-[#faf8f4] border border-[#e6e1d6] rounded-lg px-3 py-2 break-all text-[#555d58]">
          {unlockUrl}
        </div>
      </div>

      <p className="text-[11px] text-[#6b726d] leading-relaxed">
        Keep this recovery key offline and separate from the unlock link. {thresholdM} trustees
        must combine their keys in the browser to unlock this vault. Not a legal will / not legally binding.
      </p>
    </div>
  );
}

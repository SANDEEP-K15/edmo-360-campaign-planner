'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatProposal } from '@/lib/chat/reply';
import { api, messageOf, performChatAction } from '@/lib/client/api';
import { Button, buttonClass } from './ui';

interface ProposalState extends ChatProposal {
  id: number;
  status: 'waiting' | 'working' | 'done';
}
interface Message {
  id: number;
  from: 'user' | 'assistant';
  text: string;
  proposals: ProposalState[];
}

const DONE_TEXT = {
  create_campaign: 'Campaign created. Say "approve the plan" when the recommendations look right.',
  approve_plan: 'Plan approved and assets drafted. Say "approve the drafts" to review them here.',
  approve_asset: 'Approved.',
  launch: 'Launched (simulated).',
};

/** Plain-language route through the same flow. Nothing happens until a Confirm button is pressed. */
export function ChatPanel() {
  const router = useRouter();
  const campaignId = usePathname().match(/^\/campaigns\/(?!new$)([^/]+)$/)?.[1];
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const nextId = useRef(1);
  const end = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, from: 'assistant', text: 'Tell me about the event, for example "Plan a webinar for the Online MBA on Jan 14 with $4,000". I will ask you to confirm before anything is created, approved or launched.', proposals: [] },
  ]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages, open]);

  const add = (from: Message['from'], text: string, proposals: ChatProposal[] = []) =>
    setMessages((all) => [...all, { id: nextId.current++, from, text, proposals: proposals.map((p) => ({ ...p, id: nextId.current++, status: 'waiting' })) }]);

  const setStatus = (proposalId: number, status: ProposalState['status']) =>
    setMessages((all) => all.map((m) => ({ ...m, proposals: m.proposals.map((p) => (p.id === proposalId ? { ...p, status } : p)) })));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    add('user', text);
    setSending(true);
    try {
      const reply = await api.chat(text, campaignId);
      add('assistant', reply.text, reply.proposals);
    } catch (error) {
      add('assistant', messageOf(error));
    }
    setSending(false);
  }

  async function confirm(proposal: ProposalState) {
    setStatus(proposal.id, 'working');
    try {
      const campaign = await performChatAction(proposal.action);
      setStatus(proposal.id, 'done');
      if (proposal.action.type !== 'approve_asset') add('assistant', DONE_TEXT[proposal.action.type]);
      else if (campaign.launchBlockers.length === 0) add('assistant', 'That was the last one. Say "launch" when you are ready.');
      if (proposal.action.type === 'create_campaign') router.push(`/campaigns/${campaign.id}`);
      else router.refresh();
    } catch (error) {
      setStatus(proposal.id, 'waiting');
      add('assistant', messageOf(error));
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${buttonClass()} fixed right-5 bottom-5 px-5 py-3 shadow-lg`}>
        Plan by chat
      </button>
    );
  }
  return (
    <section aria-label="Plan by chat" className="fixed inset-x-3 bottom-3 z-10 flex h-[min(38rem,85dvh)] flex-col rounded-xl border border-line bg-white shadow-2xl sm:left-auto sm:w-96">
      <header className="flex items-center justify-between border-b border-line py-2 pr-2 pl-4">
        <h2>Plan by chat</h2>
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Close
        </Button>
      </header>
      <div className="grow space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className={message.from === 'user' ? 'flex justify-end' : 'space-y-3'}>
            <p className={`rounded-lg px-3 py-2 whitespace-pre-line ${message.from === 'user' ? 'max-w-[85%] bg-brand text-white' : 'bg-canvas'}`}>{message.text}</p>
            {message.proposals.map((proposal) => (
              <Proposal key={proposal.id} proposal={proposal} onConfirm={() => confirm(proposal)} />
            ))}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <input aria-label="Message" value={input} maxLength={500} onChange={(e) => setInput(e.target.value)} placeholder="Describe your event" className="input" />
        <Button type="submit" disabled={sending || input.trim() === ''}>
          Send
        </Button>
      </form>
    </section>
  );
}

function Proposal({ proposal, onConfirm }: { proposal: ProposalState; onConfirm: () => void }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="font-semibold">{proposal.title}</p>
      <ul className="my-2 space-y-1 text-muted">
        {proposal.details.map((detail, i) => (
          <li key={i} className="break-words whitespace-pre-line">
            {detail}
          </li>
        ))}
      </ul>
      {proposal.status === 'done' ? (
        <p className="font-semibold text-brand">Confirmed</p>
      ) : (
        <Button onClick={onConfirm} disabled={proposal.status === 'working'}>
          {proposal.status === 'working' ? 'Working…' : proposal.confirmLabel}
        </Button>
      )}
    </div>
  );
}

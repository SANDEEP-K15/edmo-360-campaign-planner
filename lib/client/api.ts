import type { ChatAction, ChatReply } from '@/lib/chat/reply';
import type { CampaignView } from '@/lib/domain/campaign';
import type { AssetContent, Brief, OptionPatch } from '@/lib/domain/schemas';

/** Typed calls to our own API. Every server refusal arrives here as an ApiError. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super(message);
  }
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('OFFLINE', 'Could not reach the server. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error?.code ?? 'UNKNOWN', data?.error?.message ?? 'Something went wrong. Try again.', data?.error?.details?.fieldErrors);
  }
  return data as T;
}

const campaignPath = (id: string) => `/campaigns/${encodeURIComponent(id)}`;

export const api = {
  signIn: (userId: string) => send<unknown>('POST', '/session', { userId }),
  createCampaign: (brief: Brief) => send<CampaignView>('POST', '/campaigns', brief),
  updateBrief: (id: string, brief: Brief) => send<CampaignView>('PUT', `${campaignPath(id)}/brief`, brief),
  updateOption: (id: string, optionId: string, patch: OptionPatch) => send<CampaignView>('PATCH', `${campaignPath(id)}/options/${optionId}`, patch),
  approvePlan: (id: string, version: number) => send<CampaignView>('POST', `${campaignPath(id)}/approve-plan`, { version }),
  editAsset: (id: string, assetId: string, revision: number, content: AssetContent) =>
    send<CampaignView>('PATCH', `${campaignPath(id)}/assets/${assetId}`, { revision, content }),
  approveAsset: (id: string, assetId: string, revision: number) => send<CampaignView>('POST', `${campaignPath(id)}/assets/${assetId}/approve`, { revision }),
  regenerateAsset: (id: string, assetId: string, revision: number) =>
    send<CampaignView>('POST', `${campaignPath(id)}/assets/${assetId}/regenerate`, { revision }),
  launch: (id: string, version: number) => send<CampaignView>('POST', `${campaignPath(id)}/launch`, { confirm: true, version }),
  chat: (message: string, campaignId?: string) => send<ChatReply>('POST', '/chat', { message, campaignId }),
};

/** Carries out a chat proposal after the user pressed Confirm, using the same calls as the main UI. */
export function performChatAction(action: ChatAction): Promise<CampaignView> {
  switch (action.type) {
    case 'create_campaign':
      return api.createCampaign(action.brief);
    case 'approve_plan':
      return api.approvePlan(action.campaignId, action.version);
    case 'approve_asset':
      return api.approveAsset(action.campaignId, action.assetId, action.revision);
    case 'launch':
      return api.launch(action.campaignId, action.version);
  }
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

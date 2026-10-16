import { loadCloudConsent } from './storage';

/**
 * Gate for every cloud-touching call (judge, transcribe, snap, sketch
 * recognition). 方案 "必须上云处理的部分...要让学习者和监护人明确知道并同
 * 意": until ConsentGate has recorded an explicit "yes", nothing leaves the
 * phone — callers that get `false` here fall back to their existing
 * AI-unavailable path exactly as if the server had no key configured.
 */
export async function hasCloudConsent(): Promise<boolean> {
  return (await loadCloudConsent()) === true;
}

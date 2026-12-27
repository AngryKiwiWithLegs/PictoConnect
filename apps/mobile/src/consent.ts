import { hasServer } from './config';
import { loadCloudConsent } from './storage';

/**
 * Gate for every cloud-touching call (judge, transcribe, snap, sketch
 * recognition). The plan: "anything that must be processed in the cloud... the learner and guardian must clearly know and
 * agree": until ConsentGate has recorded an explicit "yes", nothing leaves the
 * phone — callers that get `false` here fall back to their existing
 * AI-unavailable path exactly as if the server had no key configured.
 */
export async function hasCloudConsent(): Promise<boolean> {
  return hasServer() && (await loadCloudConsent()) === true;
}

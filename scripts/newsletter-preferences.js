// Pure, read-only preflight. No network, subscriber writes, reactivation, or sending.
// Supply reconciled live master/Sender status and latest verified preference record;
// any unresolved or conflicting request excludes the contact until reviewed.
const TOPICS = Object.freeze(['events','research','impact','partnerships','advocacy']);
const FREQUENCIES = Object.freeze(['monthly_only','monthly_plus_selected_alerts']);
function preferenceDecision(contact, preference, campaign) {
  if (!contact || contact.consent_status !== 'confirmed' ||
      contact.subscription_status !== 'active' || contact.sender_status !== 'active' ||
      !contact.sender_id || contact.in_main_group !== true) return 'hold_subscription';
  if (!campaign || !['monthly_digest','special_alert'].includes(campaign.kind)) return 'hold_campaign';
  if (campaign.kind === 'special_alert' && !TOPICS.includes(campaign.topic)) return 'hold_campaign';
  if (preference == null) return campaign.kind === 'monthly_digest' ? 'eligible_for_review' : 'hold_no_preference';
  if (preference.sender_id !== contact.sender_id ||
      preference.verification_status !== 'verified' ||
      preference.action_status !== 'applied' ||
      preference.has_unresolved_request !== false ||
      !FREQUENCIES.includes(preference.frequency) ||
      !Array.isArray(preference.topics) ||
      preference.topics.some(t => !TOPICS.includes(t)) ||
      new Set(preference.topics).size !== preference.topics.length) return 'hold_preference';
  if (campaign.kind === 'monthly_digest') return 'eligible_for_review';
  return preference.frequency === 'monthly_plus_selected_alerts' && preference.topics.includes(campaign.topic)
    ? 'eligible_for_review' : 'hold_preference';
}
module.exports = { preferenceDecision, TOPICS, FREQUENCIES };

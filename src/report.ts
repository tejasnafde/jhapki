// The mail draft for feedback and problem reports.
import * as Device from 'expo-device';
import { Linking, Platform } from 'react-native';
import { BRAND } from './brand';
import { track } from './events';

export type MailKind = 'Feedback' | 'Problem';

// Some Samsung phones give the whole build number as the system's name.
const system = Platform.OS === 'android' ? 'Android' : Device.osName ?? Platform.OS;

/** A mail draft to the owner. A problem report lists the app and phone details in the draft, where the user can delete them. */
function mailto(kind: MailKind): string {
  const phone = [`App: ${BRAND.name} ${BRAND.version}`, Device.modelName ? `Phone: ${Device.modelName}` : '', `System: ${system} ${Device.osVersion ?? Platform.Version}`].filter(Boolean).join('\n');
  const body = kind === 'Problem' ? `What went wrong?\n\n\nThese help us find it. Delete any you would rather not send.\n${phone}` : 'What would make this better?\n\n';
  return `mailto:${BRAND.email}?subject=${encodeURIComponent(`[${BRAND.name}] ${kind}`)}&body=${encodeURIComponent(body)}`;
}

/** Opens the draft. False when no mail app opened; the caller then shows the address. */
export async function openMail(kind: MailKind): Promise<boolean> {
  try {
    await Linking.openURL(mailto(kind));
  } catch {
    return false;
  }
  if (kind === 'Feedback') track('feedback_opened');
  else track('problem_report_opened');
  return true;
}

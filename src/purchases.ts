// The one purchase: pay once, no ads for life (RevenueCat, entitlement "no_ads").
// It removes every ad and unlocks nothing else. Off until a public SDK key is set in app.json extra.revenuecat.
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { track } from './events';
import { saveSettings, usePlayer } from './player';

type RC = typeof import('react-native-purchases').default;
type CustomerInfo = import('react-native-purchases').CustomerInfo;
type Package = import('react-native-purchases').PurchasesPackage;

export const NO_ADS = 'no_ads';
export type Bought = 'yes' | 'cancelled' | 'pending' | 'failed';
export type Restored = 'yes' | 'nothing' | 'failed';
let rc: RC | null = null;
let pkg: Package | null = null;

function apply(info: CustomerInfo): boolean {
  const on = NO_ADS in info.entitlements.active;
  if (on !== usePlayer.getState().settings.noAds) saveSettings({ noAds: on });
  return on;
}

/** Starts the SDK once. False without a key or without the native module. */
function connect(): boolean {
  if (rc) return true;
  if (Platform.OS === 'web') return false;
  const keys = ((Constants.expoConfig?.extra ?? {}) as { revenuecat?: { ios?: string; android?: string } }).revenuecat;
  const key = Platform.OS === 'ios' ? keys?.ios : keys?.android;
  if (!key) return false;
  try {
    // Lazy, so a build without the native module still runs.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases') as typeof import('react-native-purchases');
    mod.default.configure({ apiKey: key });
    rc = mod.default;
    // A payment that was pending (for example cash or a parent's approval) arrives here later.
    rc.addCustomerInfoUpdateListener(apply);
    return true;
  } catch {
    return false;
  }
}

/** Reads what the user owns, and the product with the store's own price. True when there is something to buy. */
export async function loadStore(): Promise<boolean> {
  if (!connect() || !rc) return false;
  try {
    apply(await rc.getCustomerInfo());
    const offerings = await rc.getOfferings();
    pkg = offerings.current?.lifetime ?? offerings.current?.availablePackages[0] ?? null;
  } catch {
    // Offline: ads stay as they were, and the sheet offers Try again.
  }
  usePlayer.setState({ price: pkg?.product.priceString ?? null });
  return pkg != null;
}

export async function buyNoAds(): Promise<Bought> {
  if (!rc || !pkg) {
    track('noads_failed', { step: 'buy', reason: 'no_store' });
    return 'failed';
  }
  track('noads_started');
  try {
    if (apply((await rc.purchasePackage(pkg)).customerInfo)) {
      track('noads_bought');
      return 'yes';
    }
    track('noads_failed', { step: 'buy', reason: 'not_owned' });
    return 'failed';
  } catch (e) {
    const { code } = e as { code?: string };
    if (code === rc.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      track('noads_cancelled');
      return 'cancelled';
    }
    if (code === rc.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) {
      track('noads_pending');
      return 'pending';
    }
    track('noads_failed', { step: 'buy', reason: 'error' });
    return 'failed';
  }
}

export async function restoreNoAds(): Promise<Restored> {
  if (!connect() || !rc) {
    track('noads_failed', { step: 'restore', reason: 'no_store' });
    return 'failed';
  }
  try {
    if (apply(await rc.restorePurchases())) {
      track('noads_restored');
      return 'yes';
    }
    track('noads_failed', { step: 'restore', reason: 'not_owned' });
    return 'nothing';
  } catch {
    track('noads_failed', { step: 'restore', reason: 'error' });
    return 'failed';
  }
}

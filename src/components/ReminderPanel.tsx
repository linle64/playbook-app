"use client";

import { useEffect, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Switch } from "@astryxdesign/core/Switch";
import { Selector } from "@astryxdesign/core/Selector";
import { Button } from "@astryxdesign/core/Button";
import { useCopy, useLocale } from "@/lib/i18n/client";
import { DEFAULT_HOUR, DEFAULT_WEEKDAY } from "@/lib/reminders";
import { formatHourOfDay, weekdayNames } from "@/lib/format";
import { VAPID_PUBLIC_KEY, currentSubscription, pushSupport, urlBase64ToUint8Array, type PushSupport } from "@/lib/pwa";
import {
  disableEmailReminder,
  disableReminder,
  getEmailReminder,
  getReminder,
  saveEmailReminder,
  saveReminder,
} from "@/app/actions/reminders";
import { Divider } from "@astryxdesign/core/Divider";


type Props = {
  onClose: () => void;
  onToast: (body: string, isError?: boolean) => void;
  /** Confirmed email on the account, or null for anonymous users. */
  email: string | null;
  onAddEmail: () => void;
};

/**
 * Weekly reminder settings, shown inline under the header: a notification
 * where the browser supports web push, an email for everyone with an account.
 * Both use the same day and time.
 */
export function ReminderPanel({ onClose, onToast, email, onAddEmail }: Props) {
  const copy = useCopy();
  const { intl } = useLocale();
  const DAY_OPTIONS = weekdayNames(intl).map((label, i) => ({ value: String(i), label }));
  const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: formatHourOfDay(h, intl) }));
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [isOn, setIsOn] = useState(false);
  const [isEmailOn, setIsEmailOn] = useState(false);
  const [weekday, setWeekday] = useState(DEFAULT_WEEKDAY);
  const [hour, setHour] = useState(DEFAULT_HOUR);
  const [isBusy, setIsBusy] = useState(false);
  const timezone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  // Load what this browser already has.
  useEffect(() => {
    const s = pushSupport();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- capability check runs in the browser only
    setSupport(s);
    if (email) {
      void getEmailReminder().then((result) => {
        if (result.ok && result.data) {
          setIsEmailOn(result.data.enabled);
          setWeekday(result.data.weekday);
          setHour(result.data.hour);
        }
      });
    }
    if (s !== "supported") return;
    void (async () => {
      const sub = await currentSubscription();
      if (!sub) return;
      const result = await getReminder(sub.endpoint);
      if (result.ok && result.data) {
        setIsOn(result.data.enabled);
        setWeekday(result.data.weekday);
        setHour(result.data.hour);
      }
    })();
  }, [email]);

  const saveEmail = async (next: { on: boolean; weekday: number; hour: number }) => {
    setIsBusy(true);
    const result = next.on
      ? await saveEmailReminder({ weekday: next.weekday, hour: next.hour, timezone })
      : await disableEmailReminder();
    setIsBusy(false);
    if (!result.ok) {
      onToast(result.message || copy.errors.generic, true);
      return;
    }
    setIsEmailOn(next.on);
    onToast(next.on ? copy.reminder.emailSaved : copy.reminder.emailOff);
  };

  /** Day or time changed: update whichever channels are on. */
  const reschedule = (w: number, h: number) => {
    setWeekday(w);
    setHour(h);
    if (isOn) void save({ on: true, weekday: w, hour: h });
    if (isEmailOn) void saveEmail({ on: true, weekday: w, hour: h });
  };

  const save = async (next: { on: boolean; weekday: number; hour: number }) => {
    setIsBusy(true);
    try {
      if (!next.on) {
        const sub = await currentSubscription();
        if (sub) {
          await disableReminder(sub.endpoint);
          await sub.unsubscribe();
        }
        setIsOn(false);
        onToast(copy.reminder.off);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setIsOn(false);
        onToast(copy.reminder.denied, true);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const result = await saveReminder(json, { weekday: next.weekday, hour: next.hour, timezone });
      if (!result.ok) {
        onToast(copy.errors.generic, true);
        return;
      }
      setIsOn(true);
      onToast(copy.reminder.saved);
    } catch {
      onToast(copy.errors.generic, true);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2}>{copy.reminder.heading}</Heading>
          <Text type="supporting" color="secondary">
            {copy.reminder.description}
          </Text>
        </VStack>

        {support === "ios-needs-install" && <Text>{copy.reminder.iosInstallFirst}</Text>}
        {(support === "unsupported" || support === "not-configured") && <Text>{copy.reminder.unsupported}</Text>}

        {support === "supported" && (
          <Switch
            label={copy.reminder.switchLabel}
            value={isOn}
            isDisabled={isBusy}
            onChange={(on) => void save({ on, weekday, hour })}
          />
        )}

        <Divider />

        <VStack gap={2}>
          <Text weight="semibold">{copy.reminder.emailHeading}</Text>
          {email ? (
            <Switch
              label={copy.reminder.emailSwitch}
              description={copy.reminder.emailTo(email)}
              value={isEmailOn}
              isDisabled={isBusy}
              onChange={(on) => void saveEmail({ on, weekday, hour })}
            />
          ) : (
            <VStack gap={2} hAlign="start">
              <Text type="supporting" color="secondary">
                {copy.reminder.emailNeedsAccount}
              </Text>
              <Button label={copy.reminder.emailAddAccount} variant="secondary" onClick={onAddEmail} />
            </VStack>
          )}
        </VStack>

        {(support === "supported" || email) && (
          <VStack gap={1}>
            <HStack gap={3} wrap="wrap">
              <Selector
                label={copy.reminder.dayLabel}
                options={DAY_OPTIONS}
                value={String(weekday)}
                isDisabled={isBusy}
                onChange={(v) => reschedule(Number(v), hour)}
                width={160}
              />
              <Selector
                label={copy.reminder.timeLabel}
                options={HOUR_OPTIONS}
                value={String(hour)}
                isDisabled={isBusy}
                onChange={(v) => reschedule(weekday, Number(v))}
                width={140}
              />
            </HStack>
            <Text type="supporting" color="secondary">
              {timezone}
            </Text>
          </VStack>
        )}

        <HStack>
          <Button label={copy.reminder.close} variant="secondary" onClick={onClose} />
        </HStack>
      </VStack>
    </Card>
  );
}

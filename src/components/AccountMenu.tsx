"use client";

import { DropdownMenu, type DropdownMenuOption } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import {
  ArrowDownTrayIcon,
  ArrowLeftStartOnRectangleIcon,
  ArrowRightEndOnRectangleIcon,
  BellIcon,
  DevicePhoneMobileIcon,
  EnvelopeIcon,
  QueueListIcon,
  SparklesIcon,
  CommandLineIcon,
  ArrowUpTrayIcon,
  LanguageIcon,
  CheckIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { useCopy, useLocale } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/locales";

type Props = {
  isAnonymous: boolean;
  email: string | null;
  onAddEmail: () => void;
  onExport: () => void;
  onSignOut: () => void;
  onAddSeveral: () => void;
  onReminder: () => void;
  onPro: () => void;
  onAgent: () => void;
  onImport: () => void;
  /** Present only when the browser offers an install prompt. */
  onInstall?: () => void;
};

export function AccountMenu({ isAnonymous, email, onAddEmail, onExport, onSignOut, onAddSeveral, onReminder, onPro, onAgent, onImport, onInstall }: Props) {
  const copy = useCopy();
  const { locale, setLocale } = useLocale();
  const languages: DropdownMenuOption = {
    label: copy.language.label,
    icon: LanguageIcon,
    description: copy.language.names[locale],
    items: LOCALES.map((l) => ({
      label: copy.language.names[l],
      onClick: () => setLocale(l),
      endContent: l === locale ? <Icon icon={CheckIcon} size="sm" color="accent" /> : undefined,
    })),
  };
  const tools: DropdownMenuOption[] = [
    { label: copy.account.addSeveral, icon: QueueListIcon, onClick: onAddSeveral },
    { label: copy.account.importMem, icon: ArrowUpTrayIcon, onClick: onImport },
    { label: copy.account.reminder, icon: BellIcon, onClick: onReminder },
    ...(onInstall ? [{ label: copy.account.install, icon: DevicePhoneMobileIcon, onClick: onInstall }] : []),
    { label: copy.account.agent, icon: CommandLineIcon, onClick: onAgent },
    { label: copy.account.pro, icon: SparklesIcon, onClick: onPro },
    { type: "divider" },
  ];
  const account: DropdownMenuOption[] = isAnonymous
    ? [
        {
          type: "section",
          title: copy.account.anonymousNote,
          items: [
            { label: copy.account.saveAccount, icon: EnvelopeIcon, onClick: onAddEmail },
            { label: copy.account.signIn, icon: ArrowRightEndOnRectangleIcon, href: "/login" },
          ],
        },
        { type: "divider" },
        { label: copy.account.export, icon: ArrowDownTrayIcon, onClick: onExport },
      ]
    : [
        {
          type: "section",
          title: email ? copy.account.signedInAs(email) : undefined,
          items: [{ label: copy.account.export, icon: ArrowDownTrayIcon, onClick: onExport }],
        },
        { type: "divider" },
        { label: copy.account.signOut, icon: ArrowLeftStartOnRectangleIcon, onClick: onSignOut },
      ];
  const items = [...tools, ...account, { type: "divider" } as const, languages];

  return (
    <DropdownMenu
      button={{
        label: copy.account.menu,
        variant: "ghost",
        icon: <Icon icon={UserCircleIcon} size="md" />,
        isIconOnly: true,
      }}
      hasChevron={false}
      alignment="end"
      menuWidth={280}
      presentation="adaptive"
      items={items}
    />
  );
}

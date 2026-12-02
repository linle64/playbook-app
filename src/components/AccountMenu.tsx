"use client";

import { DropdownMenu, type DropdownMenuOption } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import {
  DownloadIcon,
  LogOutIcon,
  LogInIcon,
  BellIcon,
  SmartphoneIcon,
  MailIcon,
  ListPlusIcon,
  SparklesIcon,
  SquareTerminalIcon,
  UploadIcon,
  LanguagesIcon,
  CheckIcon,
  CircleUserIcon,
  SunIcon,
  MoonIcon,
  SunMoonIcon,
} from "lucide-react";
import { useCopy, useLocale } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/locales";
import { COLOR_MODES, type ColorMode } from "@/lib/appearance";

const MODE_ICON: Record<ColorMode, typeof SunIcon> = { system: SunMoonIcon, light: SunIcon, dark: MoonIcon };
import { useColorMode } from "@/app/providers";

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
  const { mode, setMode } = useColorMode();
  const languages: DropdownMenuOption = {
    label: copy.language.label,
    icon: LanguagesIcon,
    description: copy.language.names[locale],
    items: LOCALES.map((l) => ({
      label: copy.language.names[l],
      onClick: () => setLocale(l),
      endContent: l === locale ? <Icon icon={CheckIcon} size="sm" color="accent" /> : undefined,
    })),
  };
  const appearance: DropdownMenuOption = {
    label: copy.appearance.label,
    icon: MODE_ICON[mode],
    description: copy.appearance.names[mode],
    items: COLOR_MODES.map((m) => ({
      label: copy.appearance.names[m],
      icon: MODE_ICON[m],
      onClick: () => setMode(m),
      endContent: m === mode ? <Icon icon={CheckIcon} size="sm" color="accent" /> : undefined,
    })),
  };
  const tools: DropdownMenuOption[] = [
    { label: copy.account.addSeveral, icon: ListPlusIcon, onClick: onAddSeveral },
    { label: copy.account.importMem, icon: UploadIcon, onClick: onImport },
    { label: copy.account.reminder, icon: BellIcon, onClick: onReminder },
    ...(onInstall ? [{ label: copy.account.install, icon: SmartphoneIcon, onClick: onInstall }] : []),
    { label: copy.account.agent, icon: SquareTerminalIcon, onClick: onAgent },
    { label: copy.account.pro, icon: SparklesIcon, onClick: onPro },
    { type: "divider" },
  ];
  const account: DropdownMenuOption[] = isAnonymous
    ? [
        {
          type: "section",
          title: copy.account.anonymousNote,
          items: [
            { label: copy.account.saveAccount, icon: MailIcon, onClick: onAddEmail },
            { label: copy.account.signIn, icon: LogInIcon, href: "/login" },
          ],
        },
        { type: "divider" },
        { label: copy.account.export, icon: DownloadIcon, onClick: onExport },
      ]
    : [
        {
          type: "section",
          title: email ? copy.account.signedInAs(email) : undefined,
          items: [{ label: copy.account.export, icon: DownloadIcon, onClick: onExport }],
        },
        { type: "divider" },
        { label: copy.account.signOut, icon: LogOutIcon, onClick: onSignOut },
      ];
  const items = [...tools, ...account, { type: "divider" } as const, appearance, languages];

  return (
    <DropdownMenu
      button={{
        label: copy.account.menu,
        variant: "ghost",
        icon: <Icon icon={CircleUserIcon} size="md" />,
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

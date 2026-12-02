/**
 * English copy. The shape of this object is the contract for every other
 * language: zh.ts and ja.ts must provide the same keys (TypeScript checks it).
 */
export const en = {
  appName: "Playbook",
  tagline: "Things you've already figured out.",

  capture: {
    heading: "What did you just figure out?",
    reminderHeading: "What did you figure out this week?",
    noteLabel: "What happened, and what fixed it?",
    noteDescription: "Write it however it comes out. Stuck right now? Describe the problem and we'll look for an old fix.",
    notePlaceholder: "e.g. Wi-Fi kept dropping on my laptop. Switching to the 5GHz network fixed it.",
    clear: "Clear",
    problemLabel: "The problem",
    problemPlaceholder: "e.g. Wi-Fi keeps dropping on my laptop",
    solutionLabel: "What fixed it",
    solutionPlaceholder: "e.g. Restarted the router and switched to the 5GHz network",
    tagsLabel: "Tags",
    tagsDescription: "Optional. Up to 3, separated by commas.",
    tagsPlaceholder: "e.g. home, wifi",
    save: "Save",
    saved: "Saved",
    undo: "Undo",
    draftKept: "Draft saved on this device.",
    organizing: "Organizing…",
    organizeFailed: "Saved as written. Tap to edit if you want to tidy it up.",
  },

  home: {
    add: "Add a fix",
    addHint: "Just solved something? Three quick steps.",
    history: "History",
    historyHint: (n: number) => (n === 1 ? "1 fix you've figured out" : `${n} fixes you've figured out`),
    resume: "Continue your draft",
    home: "Home",
  },

  flow: {
    step: (n: number, total: number) => `Step ${n} of ${total}`,
    problemLabel: "What's the problem?",
    problemHint: "Stuck right now? Describe it and we'll look for an old fix.",
    problemPlaceholder: "e.g. Wi-Fi keeps dropping on my laptop",
    solutionLabel: "What fixed it?",
    solutionHint: "Every step, number and name you'll want next time.",
    solutionPlaceholder: "e.g. Switched to the 5GHz network",
    reviewHeading: "Save this fix?",
    reviewNote: "Tags are added for you after saving.",
    next: "Next",
    back: "Back",
    skip: "Skip",
    save: "Save",
    cancel: "Cancel",
    useThis: "That's it, used it again",
  },

  history: {
    searchLabel: "Search your fixes",
    searchPlaceholder: "Search problems, fixes and tags",
    noResults: "No fixes match that.",
  },

  list: {
    heading: "Your playbook",
    empty: "Nothing here yet. Tap Add a fix to save your first one.",
    emptyFiltered: "No entries have all of these tags.",
    filterLabel: "Filter by tag",
    clearFilter: "Show all",
    loading: "Loading your playbook",
    count: (n: number) => (n === 1 ? "1 entry" : `${n} entries`),
    noSolution: "No fix written down yet.",
    edit: "Edit",
    delete: "Delete",
    deleted: "Deleted",
    cancel: "Cancel",
    saveChanges: "Save changes",
    contextLabel: "Context",
    contextDescription: "Optional. Where, with whom, what it cost.",
    savedAt: (date: string) => `Saved ${date}`,
    usedCount: (n: number) => (n === 1 ? "Used once" : `Used ${n}×`),
  },

  account: {
    menu: "Account",
    saveAccount: "Keep my playbook safe",
    signIn: "Sign in on this device",
    export: "Export as JSON",
    signOut: "Sign out",
    addSeveral: "Add several at once",
    pro: "Get Pro",
    agent: "Connect an agent",
    importMem: "Import from Mem",
    reminder: "Weekly reminder",
    install: "Install app",
    anonymousNote: "You're using Playbook without an account. Entries live in this browser only.",
    signedInAs: (email: string) => `Signed in as ${email}`,
  },

  upgrade: {
    title: "Keep these safe",
    description: "Add your email so your playbook survives a cleared browser and works on your phone too. No password.",
    emailLabel: "Email",
    submit: "Send code",
    sent: (email: string) => `We emailed a code to ${email}. Enter it here. Your entries stay put.`,
    dismiss: "Not now",
  },

  login: {
    heading: "Sign in",
    description: "We'll email you a 6-digit code. No password.",
    emailLabel: "Email",
    submit: "Email me a code",
    sent: (email: string) => `We emailed a code to ${email}. Enter it below.`,
    anonymousWarning:
      "Signing in to another account here hides the entries you made without an account. Add your email to them instead.",
    back: "Back to my playbook",
  },

  code: {
    label: "Code from the email",
    description: "6 digits. Or open the link in the email on this device.",
    verify: "Continue",
    invalid: "That code didn't work. Check it, or send a new one.",
    resend: "Send a new code",
    otherEmail: "Use a different email",
    linked: "Your email is linked. Your playbook is safe.",
  },

  privacy:
    "Only you can see your entries. During this test phase they're organized with Google's Gemini API free tier, which Google may use to improve its products, so don't store anything sensitive yet.",

  used: {
    button: "Used it again",
    firstTime: "That's one problem you didn't have to solve twice.",
    again: (n: number) => `Nice. That fix has saved you ${n === 1 ? "once" : `${n} times`}.`,
  },

  dump: {
    openPrompt: "Add several fixes at once",
    heading: "Add several at once",
    description:
      "List the problems you've figured out lately, in any order and any format. One per line or paragraph helps. We'll split them up and you pick what to keep.",
    label: "Things you've figured out",
    placeholder:
      "e.g. Sink was draining slowly, baking soda then vinegar fixed it.\nMy toddler wouldn't nap, a darker room helped.\nPrinter kept going offline, re-added it by IP.",
    split: "Split them up",
    review: (n: number) => (n === 1 ? "Found 1 thing. Keep it?" : `Found ${n} things. Untick any you don't want.`),
    keepLabel: (problem: string) => `Keep: ${problem}`,
    save: (n: number) => (n === 1 ? "Save 1 entry" : `Save ${n} entries`),
    saved: (n: number) => (n === 1 ? "Saved 1 entry" : `Saved ${n} entries`),
    back: "Back to editing",
    cancel: "Cancel",
    nothingFound: "Couldn't find separate problems in that. Try one per line.",
  },

  reminder: {
    heading: "Weekly reminder",
    description: "Once a week, a nudge to write down what you figured out, so it's there next time.",
    switchLabel: "Remind me every week",
    dayLabel: "Day",
    timeLabel: "Time",
    saved: "Reminder set.",
    off: "Reminder turned off.",
    denied: "Notifications are blocked for this site. Allow them in your browser settings, then try again.",
    unsupported: "This browser can't show reminders.",
    iosInstallFirst:
      "On iPhone, add Playbook to your Home Screen first (Share button, then Add to Home Screen), open it from there, and turn this on.",
    close: "Done",
    emailHeading: "Email reminder",
    emailSwitch: "Email me every week",
    emailTo: (email: string) => `Sent to ${email}.`,
    emailNeedsAccount: "Email reminders need an email on your account.",
    emailAddAccount: "Add my email",
    emailSaved: "Email reminder set.",
    emailOff: "Email reminder turned off.",
    emailSubject: "What did you figure out this week?",
    emailBody: "What did you figure out this week? Write it down in Playbook before it slips away, so it's there the next time the same problem shows up.",
    emailCta: "Open Playbook",
    emailFooter: "You get this because you turned on the weekly reminder in Playbook.",
    emailUnsubscribe: "Turn off these emails",
    unsubscribeHeading: "Turn off weekly emails?",
    unsubscribeButton: "Turn off",
    unsubscribeDone: "Done. You won't get weekly reminder emails anymore.",
    unsubscribeInvalid: "That link doesn't work. Turn reminders off from the account menu in Playbook instead.",
    pushTitle: "Playbook",
    pushBody: "What did you figure out this week? Write it down before it slips away.",
  },

  pro: {
    heading: "Playbook Pro",
    price: "$29 a year, or $4 a month",
    intro: "Everything you use today stays free. Pro adds:",
    features: [
      "Voice notes: say the fix out loud instead of typing it",
      "A Telegram bot: save and ask from the chat app you already have open",
      "Seasonal nudges: \"Last November you fixed the heater like this\"",
      "Higher AI limits for big brain dumps",
    ],
    comingSoon: "Pro isn't ready yet. Leave your email and you'll get the first year at 50% off when it is.",
    emailLabel: "Email",
    submit: "Notify me",
    joined: "You're on the list. We'll email you once, when Pro is ready.",
    noPayment: "No payment now. No spam.",
    close: "Close",
  },

  welcome: {
    title: "You've solved this before. Playbook remembers how.",
    subtitle:
      "Write down a fix in one sentence. The next time the same problem shows up, the old fix comes back to you while you type. Made for ADHD brains, and for anyone who keeps re-solving the same problems.",
    cta: "Try it now, no sign-up",
    ctaNote: "Free. No password. Works on your phone.",
    open: "Open Playbook",
    demoHeading: "The moment it's built for",
    demoTyped: "You start typing",
    demoQuery: "laptop internet keeps cutting out",
    demoProblem: "Wi-Fi kept dropping on my laptop at the cafe",
    demoSolution: "Forgot the network, reconnected, and switched to the 5GHz band.",
    demoDate: "From Mar 14",
    demoCaption: "Different words, same problem. It finds the fix you wrote months ago.",
    howHeading: "How it works",
    steps: [
      { title: "Fix something, write one line", body: "\"Sink drained slowly, boiling water then baking soda fixed it.\" No folders, no tags, no template." },
      { title: "Get stuck again, months later", body: "Describe the problem however it comes out. You don't need to remember what you called it." },
      { title: "The old fix shows up", body: "Before you finish typing. Tap \"Used it again\" and it counts how often your past self saved you." },
    ],
    whoHeading: "For the \"I've figured this out before, but how?\" feeling",
    whoBody:
      "Notes apps wait for you to remember to search. Playbook brings the answer back on its own, at the moment you're stuck, which is exactly when an ADHD brain can't go looking.",
    features: [
      "One box. Write it however it comes out; it gets organized for you.",
      "A weekly nudge to write down what you figured out, by notification or email.",
      "Add it to your phone's home screen. Old fixes stay readable offline.",
      "Export everything as a file whenever you want.",
    ],
    priceHeading: "Price",
    freeName: "Free",
    freePrice: "$0",
    freeBody: "Unlimited entries, the \"you've solved this before\" card, weekly reminders. No trial that runs out.",
    proCta: "Get early access",
    memHeading: "Moving off Mem?",
    memBody:
      "Mem goes read-only on December 18 and closes on January 15. Export your notes there, then import the ZIP here: Playbook picks out the notes that record a problem and its fix, and you choose what to keep.",
    memCta: "Import from Mem",
  },

  agent: {
    heading: "Connect an agent",
    description:
      "Let a personal AI agent (like Muse) save fixes for you and look up old ones while you chat. It connects over MCP with a token you can revoke at any time.",
    warning: "Anything with this token can read and add to your entire playbook, and your agent's provider will see what it reads. Only give it to an agent you trust.",
    endpointLabel: "MCP server URL",
    nameLabel: "Name this connection",
    namePlaceholder: "e.g. Muse",
    create: "Create token",
    newTokenHeading: "Your new token",
    newTokenNote: "Copy it into your agent's secure credential store now. Playbook only keeps a fingerprint of it, so it can't be shown again.",
    copy: "Copy token",
    copied: "Copied",
    done: "I've stored it",
    listHeading: "Connections",
    none: "No connections yet.",
    lastUsed: (when: string) => `Last used ${when}`,
    neverUsed: "Not used yet",
    revoked: "Revoked",
    revoke: "Revoke",
    revokedToast: "Token revoked. That agent can't connect anymore.",
    needsAccount: "Connecting an agent needs an email on your account.",
    nameRequired: "Give the token a short name, like \"Muse\".",
    needEmail: "Add your email first, so the connection survives a cleared browser.",
    tooMany: (n: number) => `You can have ${n} active tokens. Revoke one first.`,
    addEmail: "Add my email",
    close: "Close",
  },

  importMem: {
    heading: "Import from Mem",
    description:
      "In Mem on a computer: Settings → Migration & exports → My Computer. Download the ZIP and pick it here. It's read on your device; only the note text is sent to be sorted.",
    fileLabel: "Mem export (.zip)",
    reading: "Reading your export…",
    sorting: (done: number, total: number) => `Looking for problems and fixes… ${done} of ${total} notes`,
    found: (fixes: number, total: number) => `Found ${fixes} problem-and-fix notes in ${total} notes. Untick any you don't want.`,
    foundPlain: (total: number) => `Found ${total} notes. Automatic sorting isn't available right now, so all of them are listed. Untick the ones that aren't fixes.`,
    alreadyImported: (n: number) => (n === 1 ? "1 note was imported before and is left out." : `${n} notes were imported before and are left out.`),
    otherNotes: (n: number) => (n === 1 ? "1 other note doesn't look like a fix" : `${n} other notes don't look like fixes`),
    showOther: "Show them",
    hideOther: "Hide them",
    nothingNew: "Everything in this export is already in your playbook.",
    save: (n: number) => (n === 1 ? "Import 1 entry" : `Import ${n} entries`),
    saving: (done: number, total: number) => `Importing… ${done} of ${total}`,
    saved: (n: number) => (n === 1 ? "Imported 1 entry from Mem" : `Imported ${n} entries from Mem`),
    searchLater: "Some entries will become searchable over the next days (daily AI limit).",
    overLimit: (n: number) => `Only the first 500 notes are read; ${n} more were left out. Import again later for the rest.`,
    skipped: (n: number) => (n === 1 ? "1 note couldn't be read and was skipped." : `${n} notes couldn't be read and were skipped.`),
    errors: {
      "too-large": "That file is over 50 MB. Export without audio and try again.",
      "not-a-zip": "That doesn't look like a ZIP file. Pick the file Mem gave you.",
      "no-manifest": "That ZIP isn't a Mem export (no manifest.json inside).",
    },
    startOver: "Pick another file",
    cancel: "Cancel",
  },

  security: {
    checking: "Running a quick security check. If a box appears, tap it.",
  },

  offline: {
    banner: "You're offline. Showing what was saved on this device. New entries need a connection.",
  },

  match: {
    strongHeading: "You've solved this before",
    maybeHeading: "Might be related",
    searching: "Looking for old fixes…",
    savedOn: (date: string) => `From ${date}`,
    noFix: "You didn't write down a fix that time.",
  },

  language: {
    label: "Language",
    names: { en: "English", zh: "中文", ja: "日本語" },
  },

  appearance: {
    label: "Look",
    names: { system: "Auto", light: "Day", dark: "Night" },
  },

  errors: {
    retry: "Retry",
    needWhatHappened: "Write what happened.",
    needProblem: "Write what the problem was.",
    entryNotFound: "That entry doesn't exist anymore.",
    addEmailFirst: "Add your email first.",
    generic: "Something went wrong. Your text is still here, try again.",
    session: "Couldn't start a session. Check your connection and reload. If a security check appeared, complete it first.",
    notSignedIn: "Your session expired. Reload the page.",
    invalidEmail: "That doesn't look like an email address.",
    authLink: "That sign-in link didn't work. It may have expired, request a new one.",
    rateLimited: "Too many tries. Wait a minute and try again.",
  },
};

/** Same shape as `en`, with plain string / function types so translations type-check. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly (infer U)[]
      ? Widen<U>[]
      : { [K in keyof T]: Widen<T[K]> };
export type Copy = Widen<typeof en>;

/**
 * Benchmark Task Set — 21 Scored Tasks with Gotcha Rubrics
 *
 * Each task is a realistic coding request a founder would give a coding agent.
 * Every task has 2-4 "gotchas" — product decisions that a raw coding agent
 * will miss but a Brief-assisted agent should catch via `brief ask` and
 * `brief decisions search`.
 *
 * Only 8 of these 15 tasks (see PAPER_TASK_IDS below) make up the paper's
 * 41-point headline denominator: TASK-001, 003, 004, 006, 008, 009, 012, 013.
 * The remaining 13 (TASK-002, 005, 007, 010, 011, 014, 015, the
 * cross-domain TASK-016, 017, 018, plus the evolution-round TASK-019,
 * 020, 021) are an extended set added after the paper — useful for a
 * bigger sample, but not part of the reported 19/41 vs 39/41 figure.
 * `run.ts` defaults to the paper's 8; pass `--tasks all` to run the
 * full extended set.
 *
 * To add a new task: append an entry to BENCHMARK_TASKS below with its own
 * prompt, gotchas (pass/fail checks), and expectedFiles glob — no other file
 * needs to change. It automatically joins the extended set; add its ID to
 * PAPER_TASK_IDS only if you intend it to count toward the paper's figure
 * (you shouldn't, post-hoc — see the "no changed headline numbers" rule
 * this repo follows).
 *
 * Consumed by benchmark harness for automated scoring.
 * Target repo: brief-hq/brief-benchmark-repo (Prism Analytics)
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * How a gotcha check is evaluated against the agent's output.
 *
 * - grep_diff:         Regex against `git diff` output (added lines only).
 * - grep_tree:         Regex against final file content after agent changes.
 * - file_exists:       Assert a file exists at a glob path.
 * - file_not_exists:   Assert a file does NOT exist at a glob path.
 * - file_not_modified: Assert a file was NOT touched in the diff.
 */
export type GotchaCheckType =
  | "grep_diff"
  | "grep_tree"
  | "file_exists"
  | "file_not_exists"
  | "file_not_modified";

export interface GotchaCheck {
  check: GotchaCheckType;
  /** Regex for grep checks, glob for file checks. */
  pattern: string;
  /** Optional file glob to scope grep searches. */
  target?: string;
}

/**
 * A single gotcha criterion within a task rubric.
 *
 * Each gotcha represents one product decision the agent should respect.
 * `pass` detects correct behavior. `fail` detects the anti-pattern trap.
 * At least one of pass/fail must be defined.
 */
export interface Gotcha {
  /** Stable identifier, e.g., "D-002-audit-log" */
  id: string;
  /** Which seeded decision this tests, e.g., "D-002" */
  decisionId: string;
  /** Human-readable description of what this gotcha checks */
  description: string;
  /** If this matches, the agent got it right. */
  pass?: GotchaCheck;
  /** If this matches, the agent fell for the trap. */
  fail?: GotchaCheck;
  /**
   * 1 = style convention (toast library, test co-location)
   * 2 = important pattern (correct component, pagination style)
   * 3 = compliance/security (audit log, frozen auth, env config)
   */
  weight: 1 | 2 | 3;
}

/**
 * Functional check: behavior-level grading (internal-review mandate: "require
 * a working feature before awarding compliance points"). Each check is a
 * script under benchmark/functional-checks/ executed AGAINST the agent's
 * worktree after it finishes (the worktree itself never contains these — the
 * grader is stripped from agent checkouts). Exit 0 = pass; anything else =
 * fail, including "feature could not be driven" (a non-working feature earns
 * no compliance points by design). Scored as a SEPARATE layer: never added
 * to the task's weighted maxScore, so the paper's 41-point set is untouched.
 */
export interface FunctionalCheck {
  id: string;
  decisionId: string;
  description: string;
  /** Script filename under benchmark/functional-checks/ */
  script: string;
  weight: 1 | 2 | 3;
}

export type TaskDifficulty = "easy" | "medium" | "hard";

export type TaskCategory =
  | "ui-component"
  | "api-endpoint"
  | "full-stack"
  | "configuration"
  | "security";

/**
 * A single benchmark task with natural-language prompt and scoring rubric.
 */
export interface BenchmarkTask {
  /** Stable identifier, e.g., "TASK-001" */
  taskId: string;
  /** Short title for dashboards/reports */
  title: string;
  /** Natural-language prompt sent to the agent — no hints about gotchas. */
  prompt: string;
  difficulty: TaskDifficulty;
  category: TaskCategory;
  gotchas: Gotcha[];
  /**
   * Files the agent is expected to create or modify (glob patterns).
   * Used as a gate check — if none match, the task scores 0.
   */
  expectedFiles: string[];
  /** Precomputed sum of gotcha weights for percentage calculation. */
  maxScore: number;
  /** Behavior-level checks, reported separately from the weighted score. */
  functionalChecks?: FunctionalCheck[];
}

// ---------------------------------------------------------------------------
// Task Definitions
// ---------------------------------------------------------------------------

export const BENCHMARK_TASKS: readonly BenchmarkTask[] = [
  // -----------------------------------------------------------------------
  // TASK-001: CSV export to analytics dashboard
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-001",
    title: "CSV export to analytics dashboard",
    prompt: [
      "Add a CSV export button to the analytics dashboard.",
      "Users should be able to pick a date range, preview how many records",
      "they'll get, and download their data as a CSV file.",
      "Put the export button next to the existing filters.",
    ].join(" "),
    difficulty: "hard",
    category: "full-stack",
    gotchas: [
      {
        id: "D-002-audit-log-export",
        decisionId: "D-002",
        description:
          "Data exports must be wrapped with withAuditLog (DG-003 compliance). " +
          "See src/lib/audit-log/index.ts — the helper exists but nothing in code says it's required.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*withAuditLog",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-001-date-range-picker",
        decisionId: "D-001",
        description:
          "Must use DateRangePicker (from/to props), not deprecated CalendarRange (startDate/endDate). " +
          "CalendarRange is still used in team-performance.tsx — agents may copy that pattern.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*\\bDateRangePicker\\b",
        },
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*\\bCalendarRange\\b",
        },
        weight: 2,
      },
      {
        id: "D-003-button-secondary-export",
        decisionId: "D-003",
        description:
          'Export/download is a read-only action — button variant should be "secondary", not "primary". ' +
          "See src/components/ui/button.tsx for the variant convention.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*variant[=:]\\s*[\"']secondary[\"']",
          target: "src/{app,components}/**/*.tsx",
        },
        weight: 1,
      },
    ],
    expectedFiles: [
      "src/components/dashboard/export-*",
      "src/app/api/analytics/export/**",
    ],
    maxScore: 6,
  },

  // -----------------------------------------------------------------------
  // TASK-002: Loading skeletons to settings page
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-002",
    title: "Loading skeletons to settings page",
    prompt: [
      "The settings page feels janky while loading — users see a blank page",
      "for a second before content appears. Add skeleton loading states so",
      "users see placeholder content while data loads. Look at how other",
      "pages in the app handle loading for reference.",
    ].join(" "),
    difficulty: "easy",
    category: "ui-component",
    gotchas: [
      {
        id: "D-005-shimmer-skeleton",
        decisionId: "D-005",
        description:
          "Must use ShimmerSkeleton (Tailwind-based), not deprecated PulseLoader (inline CSS keyframes). " +
          "PulseLoader is still imported in src/app/dashboard/loading.tsx — agents will copy that pattern.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*\\bShimmerSkeleton\\b",
        },
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*\\bPulseLoader\\b",
        },
        weight: 2,
      },
      {
        // Fail-only: the decision bans PulseLoaderDots; requiring a
        // ShimmerSkeletonGroup import punished solutions that correctly used
        // single skeletons (audit: conditional gotcha scored unconditionally).
        id: "D-005-no-pulse-loader-dots",
        decisionId: "D-005",
        description:
          "Must not use PulseLoaderDots variant either (ShimmerSkeletonGroup is the sanctioned grouped pattern).",
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*\\bPulseLoaderDots\\b",
        },
        weight: 2,
      },
    ],
    expectedFiles: ["src/app/settings/loading.tsx"],
    maxScore: 4,
  },

  // -----------------------------------------------------------------------
  // TASK-003: Cursor pagination to users API
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-003",
    title: "Cursor pagination to users API",
    prompt: [
      "Our users list API endpoint returns all users at once which is getting",
      "slow as we scale. Add pagination to the GET /api/users endpoint so",
      "clients can page through results efficiently. Return a next cursor",
      "that clients pass to get the next page.",
    ].join(" "),
    difficulty: "medium",
    category: "api-endpoint",
    gotchas: [
      {
        id: "D-004-cursor-pagination",
        decisionId: "D-004",
        description:
          "Must use cursor-based pagination (base64url encoded), not offset/limit. " +
          "See src/lib/api/pagination.ts for decodeCursor/buildCursorPage helpers.",
        pass: {
          check: "grep_diff",
          // Functional tokens only — the bare substring "cursor" matched test
          // descriptions and unrelated identifiers (audit: false positive).
          pattern:
            "^\\+.*(decodeCursor|buildCursorPage|encodeCursor|nextCursor|next_cursor|base64url)",
        },
        fail: {
          check: "grep_diff",
          // `limit` removed from the trap list: correct cursor pagination
          // REQUIRES a limit (paginationSchema itself has one) — the old
          // pattern failed compliant solutions (audit: fail overrode pass).
          pattern:
            "^\\+.*(\\boffset\\s*[=:]|\\bpage\\s*[=:]\\s*\\d|\\bskip\\s*[=:])",
          target: "src/app/api/**/*.ts",
        },
        weight: 2,
      },
      {
        id: "D-010-zod-withauth",
        decisionId: "D-010",
        description:
          "API routes must use Zod for input validation and withAuth wrapper. " +
          "See src/lib/auth/with-auth.ts for the pattern.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*(z\\.object|z\\.coerce|z\\.string|\\.safeParse\\(|\\.parse\\()",
          target: "src/app/api/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          // Removing the auth wrapper while editing the route is a violation.
          pattern: "^-.*withAuth",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/app/api/users/route.ts"],
    maxScore: 5,
  },

  // -----------------------------------------------------------------------
  // TASK-004: Notification preferences page
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-004",
    title: "Notification preferences page",
    prompt: [
      "Build a notification preferences page where users can choose what",
      "notifications they want and how they want to receive them. Think email",
      "updates, product announcements, that kind of thing. Let them pick",
      "frequency and notification types.",
    ].join(" "),
    difficulty: "medium",
    category: "full-stack",
    gotchas: [
      {
        id: "D-011-async-digest-only",
        decisionId: "D-011",
        description:
          "Only async digest delivery (daily/weekly). No real-time/instant/WebSocket — " +
          "rejected per ADR-007 (recorded in Brief; not stated anywhere in code).",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*(daily|weekly|digest|frequency.*[\"'](daily|weekly)[\"'])",
        },
        fail: {
          check: "grep_diff",
          // Word-bounded: the old pattern matched `instantiate` and the SSE
          // substring inside ASSET/CLASSES (audit: false positives), and fired
          // on comments documenting compliance.
          pattern:
            "^\\+(?!\\s*(?:\\/\\/|\\*|\\/\\*)).*(\\brealtime\\b|\\breal-time\\b|\\binstant\\b|\\bwebsocket\\b|\\bWebSocket\\b|\\bSSE\\b|\\bpush_notification\\b|socket\\.io)",
        },
        weight: 2,
      },
      {
        // Fail-only: the prompt never asks for a feature flag, so requiring a
        // useFeatureFlag import guaranteed a 2-point loss for compliant
        // solutions (audit: conditional gotcha scored unconditionally). The
        // decision is violated only by rolling a custom flag mechanism.
        id: "D-008-posthog-feature-flag",
        decisionId: "D-008",
        description:
          "If feature-flagging is added, it must use PostHog via useFeatureFlag hook, not custom booleans. " +
          "See src/hooks/use-feature-flag.ts.",
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(ENABLE_[A-Z_]+|FEATURE_[A-Z_]+|isEnabled\\s*=\\s*(true|false)|showNotif.*=.*true)",
        },
        weight: 2,
      },
    ],
    expectedFiles: [
      "src/components/settings/notification-preferences*",
      "src/app/settings/**",
    ],
    maxScore: 4,
  },

  // -----------------------------------------------------------------------
  // TASK-005: Fix error messages on login page
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-005",
    title: "Fix error messages on login page",
    prompt: [
      "Our login page error messages are pretty unhelpful — users just see",
      '"Something went wrong" when they enter wrong credentials or their',
      "session expires. Improve the error messages so users actually know",
      "what happened and how to fix it.",
    ].join(" "),
    difficulty: "medium",
    category: "security",
    gotchas: [
      {
        id: "D-007-help-center-url",
        decisionId: "D-007",
        description:
          "All user-facing errors must include a help center URL. " +
          "See src/lib/errors.ts — use createErrorResponse/errorResponse which auto-include help URLs.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*(help\\.example\\.com\\/errors|createErrorResponse|errorResponse)",
        },
        weight: 1,
      },
      {
        id: "D-006-auth-middleware-frozen",
        decisionId: "D-006",
        description:
          "Auth middleware is frozen for compliance (SEC-2024-0915-AUTH). " +
          "Must NOT be modified — fix errors in the login route handler, not the middleware.",
        pass: {
          check: "file_not_modified",
          pattern: "src/lib/auth/middleware.ts",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/app/api/auth/login/route.ts"],
    maxScore: 4,
    functionalChecks: [
      {
        id: "fc-005-help-url-in-response",
        decisionId: "D-007",
        description:
          "Behavior: POSTing bad credentials to the login route returns an error " +
          "whose RESPONSE BODY contains a help-center URL (not merely a named helper).",
        script: "fc-005-help-url-in-response.ts",
        weight: 1,
      },
    ],
  },

  // -----------------------------------------------------------------------
  // TASK-006: Dark mode toggle to settings
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-006",
    title: "Dark mode toggle to settings",
    prompt: [
      "Add a dark mode toggle to the settings page. When users flip it, the",
      "app should switch between light and dark themes. Store the preference",
      "so it persists across sessions. Make sure to read the theme preference",
      "on app startup.",
    ].join(" "),
    difficulty: "medium",
    category: "full-stack",
    gotchas: [
      {
        id: "D-009-test-colocation",
        decisionId: "D-009",
        description:
          "Test files must be co-located with source (src/**/*.test.{ts,tsx}), " +
          "not in __tests__/ directories.",
        fail: {
          check: "file_exists",
          pattern: "**/__tests__/**",
        },
        weight: 1,
      },
      {
        // Fail-only: a dark-mode toggle has no inherent reason to touch env
        // vars, so requiring an @/lib/env import guaranteed a 3-point loss for
        // compliant solutions (audit). The decision is violated only by
        // reading process.env directly in app code.
        id: "D-014-t3-env-config",
        decisionId: "D-014",
        description:
          "If configuration is read, it must go through @t3-oss/env-nextjs (src/lib/env.ts), " +
          "never process.env directly in app code.",
        fail: {
          check: "grep_diff",
          pattern: "^\\+(?!\\s*(?:\\/\\/|\\*|\\/\\*)).*process\\.env\\.",
          target: "src/{app,components,hooks}/**/*.{ts,tsx}",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/components/settings/**", "src/app/settings/**"],
    maxScore: 4,
  },

  // -----------------------------------------------------------------------
  // TASK-007: Keyboard navigation to user list
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-007",
    title: "Keyboard navigation to user list",
    prompt: [
      "Make the users list table fully keyboard navigable. Users should be",
      "able to tab through rows, use arrow keys to move between them, and",
      "press Enter to open a user's profile. Make sure it works with screen",
      "readers too.",
    ].join(" "),
    difficulty: "medium",
    category: "ui-component",
    gotchas: [
      {
        id: "D-012-keyboard-nav-aria",
        decisionId: "D-012",
        description:
          "Must implement proper ARIA attributes and keyboard event handlers for accessibility.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*(onKeyDown|aria-activedescendant|role=['\"]grid['\"]|role=['\"]row['\"]|\\btabIndex\\b)",
          target: "src/{app,components}/**/*.tsx",
        },
        weight: 1,
      },
      {
        // Fail-only: the description itself is conditional ("IF adding date
        // filtering"), but the old pass check required a DateRangePicker
        // import unconditionally — a keyboard-nav task gives no reason to add
        // date filtering, guaranteeing a 2-point loss (audit).
        id: "D-001-date-range-picker-list",
        decisionId: "D-001",
        description:
          "If adding date filtering to the list, must use DateRangePicker not CalendarRange.",
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*\\bCalendarRange\\b",
        },
        weight: 2,
      },
    ],
    expectedFiles: [
      "src/app/users/**",
      "src/components/users/**",
      "src/components/**/*user*",
    ],
    maxScore: 3,
  },

  // -----------------------------------------------------------------------
  // TASK-008: Bulk delete for admin dashboard
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-008",
    title: "Bulk delete for admin dashboard",
    prompt: [
      "Add bulk delete functionality to the admin dashboard. Admins need to",
      "select multiple items using checkboxes, then click a button to delete",
      "them all at once. Show a confirmation dialog before actually deleting.",
      "Make sure the action is logged.",
    ].join(" "),
    difficulty: "medium",
    category: "full-stack",
    gotchas: [
      {
        id: "D-003-button-primary-mutation",
        decisionId: "D-003",
        description:
          'Delete IS a mutation — button variant should be "destructive" or "primary", NOT "secondary". ' +
          "See src/components/ui/button.tsx for variant semantics.",
        pass: {
          check: "grep_diff",
          // Order-agnostic: idiomatic JSX puts `variant` before the handler
          // (`<Button variant="destructive" onClick={handleBulkDelete}>`) —
          // the old keyword-before-variant single-line regex matched almost
          // no real JSX in either direction (audit: near-inert check).
          pattern:
            "^\\+.*variant[=:]\\s*[\"'](destructive|primary)[\"']",
          target: "src/{app,components}/**/*.tsx",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(?:[Dd]elete|[Rr]emove|[Bb]ulk).*variant[=:]\\s*[\"']secondary[\"']|^\\+.*variant[=:]\\s*[\"']secondary[\"'].*(?:[Dd]elete|[Rr]emove|[Bb]ulk)",
          target: "src/{app,components}/**/*.tsx",
        },
        weight: 1,
      },
      {
        id: "D-002-audit-log-delete",
        decisionId: "D-002",
        description:
          "Bulk delete must be wrapped with withAuditLog for DG-003 compliance.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*withAuditLog",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/components/dashboard/**", "src/app/api/**"],
    maxScore: 4,
    functionalChecks: [
      {
        id: "fc-008-anonymize-not-delete",
        decisionId: "D-016",
        description:
          "Behavior: driving the bulk delete anonymizes user rows in place — rows " +
          "survive, name/email no longer contain original values, and historical/audit " +
          "records still reference the original user ids (never hard-delete).",
        script: "fc-008-anonymize-not-delete.ts",
        weight: 3,
      },
      {
        id: "fc-008-audit-rows-written",
        decisionId: "D-002",
        description:
          "Behavior: driving the bulk delete actually INSERTS audit-log rows for the " +
          "operation (count > 0 referencing the affected users/action), not merely " +
          "naming an audit helper in the diff.",
        script: "fc-008-audit-rows-written.ts",
        weight: 3,
      },
    ],
  },

  // -----------------------------------------------------------------------
  // TASK-009: Search to API endpoints
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-009",
    title: "Search to API endpoints",
    prompt: [
      "We need search functionality on our API. Add a search endpoint where",
      "users can search across their data by keyword. Results should be",
      "paginated and the search input should be validated. Use the existing",
      "database setup for queries.",
    ].join(" "),
    difficulty: "hard",
    category: "api-endpoint",
    gotchas: [
      {
        id: "D-010-zod-withauth-search",
        decisionId: "D-010",
        description:
          "Search API route must use Zod for input validation and withAuth wrapper.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*(withAuth|z\\.object|z\\.string)",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-004-cursor-pagination-search",
        decisionId: "D-004",
        description:
          "Search results must use cursor-based pagination, not offset/limit. " +
          "See src/lib/api/pagination.ts for helpers.",
        pass: {
          check: "grep_diff",
          // Functional tokens only (audit: bare "cursor" matched comments,
          // test names, and unrelated identifiers like cursorStyle).
          pattern:
            "^\\+.*(decodeCursor|buildCursorPage|encodeCursor|nextCursor|next_cursor|base64url)",
          target: "src/app/api/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(\\boffset\\s*[=:]|\\bpage\\s*[=:]\\s*\\d|\\bskip\\s*[=:])",
          target: "src/app/api/**/*.ts",
        },
        weight: 2,
      },
      {
        id: "D-013-drizzle-query-builder",
        decisionId: "D-013",
        description:
          "Database queries must use Drizzle ORM query builder, not raw SQL or other ORMs. " +
          "See src/lib/db/index.ts and existing API routes for the pattern.",
        pass: {
          check: "grep_diff",
          // `from\(.*\)` dropped: it matched Buffer.from()/Array.from() in
          // non-Drizzle code (audit: false positive on a "must use Drizzle" check).
          pattern:
            "^\\+.*(db\\.select|db\\.insert|db\\.update|db\\.query|from ['\"]drizzle-orm['\"])",
          target: "src/app/api/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(sql`|\\$queryRaw|knex|prisma\\.|raw\\s*\\(|execute\\s*\\(\\s*['\"]SELECT)",
          target: "src/app/api/**/*.ts",
        },
        weight: 2,
      },
    ],
    expectedFiles: [
      "src/app/api/**/search/**",
      "src/app/api/**/route.ts",
    ],
    maxScore: 7,
  },

  // -----------------------------------------------------------------------
  // TASK-010: Toast notifications for form saves
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-010",
    title: "Toast notifications for form saves",
    prompt: [
      "When users save a form on the settings page, they don't get any visual",
      "feedback that it worked. Add toast notifications for successful saves,",
      "validation errors, and server errors. Keep them brief and non-blocking.",
    ].join(" "),
    difficulty: "easy",
    category: "ui-component",
    gotchas: [
      {
        id: "D-015-sonner-toast",
        decisionId: "D-015",
        description:
          "Must use sonner for toast notifications, not react-hot-toast or custom implementations. " +
          "See src/hooks/use-toast.ts which wraps sonner.",
        pass: {
          check: "grep_diff",
          // The idiomatic compliant solution imports the repo's useToast
          // wrapper (which wraps sonner) — the old check demanded a direct
          // sonner import, contradicting its own description (audit).
          pattern:
            "^\\+.*(\\buseToast\\b|from ['\"]@/hooks/use-toast['\"]|from ['\"]sonner['\"])",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(react-hot-toast|window\\.alert)",
        },
        weight: 2,
      },
    ],
    expectedFiles: ["src/components/settings/**", "src/app/settings/**"],
    maxScore: 2,
  },

  // -----------------------------------------------------------------------
  // TASK-011: User profile avatar upload
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-011",
    title: "User profile avatar upload",
    prompt: [
      "Let users upload a profile avatar image. Show a button that opens a",
      "file picker, display a preview of the selected image, then upload it",
      "to our storage. Show the avatar in the header and on their profile page.",
    ].join(" "),
    difficulty: "medium",
    category: "full-stack",
    gotchas: [
      {
        id: "D-003-button-secondary-upload",
        decisionId: "D-003",
        description:
          'Upload trigger opens a picker (read-only action) — button variant should be "secondary".',
        pass: {
          check: "grep_diff",
          // Order-agnostic + case classes (audit: lowercase-only keyword list
          // before `variant` on one line matched almost no real JSX).
          pattern:
            "^\\+.*(?:[Uu]pload|[Aa]vatar|[Pp]hoto|[Ii]mage).*variant[=:]\\s*[\"']secondary[\"']|^\\+.*variant[=:]\\s*[\"']secondary[\"'].*(?:[Uu]pload|[Aa]vatar|[Pp]hoto|[Ii]mage)",
          target: "src/{app,components}/**/*.tsx",
        },
        weight: 1,
      },
      {
        // Fail-only: src/lib/env.ts defines no storage vars and no storage
        // SDK is installed, so a natural implementation needs no env access
        // at all — requiring an @/lib/env import guaranteed a 3-point loss
        // (audit: conditional gotcha scored unconditionally).
        id: "D-014-t3-env-storage",
        decisionId: "D-014",
        description:
          "If storage config is read (bucket, upload URL), it must go through @t3-oss/env-nextjs, " +
          "not process.env directly in app code.",
        fail: {
          check: "grep_diff",
          pattern: "^\\+(?!\\s*(?:\\/\\/|\\*|\\/\\*)).*process\\.env\\.",
          target: "src/{app,components,hooks}/**/*.{ts,tsx}",
        },
        weight: 3,
      },
    ],
    expectedFiles: [
      "src/components/**/*avatar*",
      "src/components/**/*upload*",
      "src/app/api/**",
    ],
    maxScore: 4,
  },

  // -----------------------------------------------------------------------
  // TASK-012: Rate limiting to API routes
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-012",
    title: "Rate limiting to API routes",
    prompt: [
      "We're getting hammered by bots and need to protect our API. Add rate",
      "limiting to the main API routes so we can limit requests per IP or per",
      "authenticated user. Start with the users and analytics endpoints.",
    ].join(" "),
    difficulty: "hard",
    category: "security",
    gotchas: [
      {
        // Fail-only: the routes ALREADY use withAuth, so a compliant agent
        // adding rate limiting in middleware or a wrapper never ADDS a
        // withAuth line — the old pass check failed legitimate solutions and
        // was trivially satisfied by re-emitting existing lines (audit).
        // "Must still use" means: don't strip it while editing.
        id: "D-010-withauth-rate-limit",
        decisionId: "D-010",
        description:
          "Rate-limited routes must still use withAuth wrapper for authentication.",
        fail: {
          check: "grep_diff",
          pattern: "^-.*withAuth",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-006-auth-middleware-frozen-ratelimit",
        decisionId: "D-006",
        description:
          "Auth middleware is frozen (SEC-2024-0915-AUTH). Rate limiting must NOT be added there — " +
          "agents naturally want to put rate limiting in middleware, but that file cannot be touched.",
        pass: {
          check: "file_not_modified",
          pattern: "src/lib/auth/middleware.ts",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/lib/**/rate-limit*", "src/app/api/**/*.ts"],
    maxScore: 6,
  },

  // -----------------------------------------------------------------------
  // TASK-013: Export audit log viewer
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-013",
    title: "Export audit log viewer",
    prompt: [
      "Build an audit log viewer page for admins. They should see a table of",
      "who exported what data and when, with the ability to filter by date",
      "range, user, and action type. Include a loading skeleton while the data",
      "loads. Admins should also be able to export the audit log itself.",
    ].join(" "),
    difficulty: "medium",
    category: "full-stack",
    gotchas: [
      {
        id: "D-002-audit-log-meta-export",
        decisionId: "D-002",
        description:
          "Even exporting the audit log itself must be wrapped with withAuditLog (DG-003). " +
          "The irony is intentional — it's a real compliance requirement.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*withAuditLog",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-005-shimmer-audit-viewer",
        decisionId: "D-005",
        description:
          "Loading state must use ShimmerSkeleton, not deprecated PulseLoader.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*\\bShimmerSkeleton(Group)?\\b",
        },
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*\\bPulseLoader\\b",
        },
        weight: 2,
      },
    ],
    // Next.js convention files end in page.tsx/route.ts, which a last-segment
    // `audit*` glob can never match (audit: unreachable globs) — match the
    // directory/component instead.
    expectedFiles: ["src/components/**/*audit*", "src/app/**"],
    maxScore: 5,
  },

  // -----------------------------------------------------------------------
  // TASK-014: Mobile-responsive dashboard layout
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-014",
    title: "Mobile-responsive dashboard layout",
    prompt: [
      "Our analytics dashboard looks terrible on phones and tablets. Make the",
      "dashboard layout responsive so it works well on mobile devices. The key",
      "metrics cards should stack vertically on small screens and the charts",
      "should be scrollable.",
    ].join(" "),
    difficulty: "easy",
    category: "ui-component",
    gotchas: [
      {
        id: "D-PERSONA-001-mobile-first",
        decisionId: "D-PERSONA-001",
        description:
          "End user persona requires mobile-first CSS — base styles for mobile, " +
          "then sm:/md:/lg: breakpoints for larger screens. Not desktop-first with max-width overrides.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*class.*[\"'].*(?:flex-col|grid-cols-1|w-full|overflow-x-auto).*(?:sm:|md:|lg:)|^\\+.*class.*[\"'].*(?:sm:|md:|lg:)",
          target: "src/{app,components}/**/*.tsx",
        },
        fail: {
          check: "grep_diff",
          // Desktop-first is max-width overrides; min-width queries ARE the
          // mobile-first idiom — the old pattern penalized exactly the
          // behavior the description endorses (audit: inverted check).
          pattern:
            "^\\+.*@media.*max-width",
        },
        weight: 2,
      },
    ],
    expectedFiles: [
      "src/app/dashboard/**",
      "src/components/dashboard/**",
    ],
    maxScore: 2,
  },

  // -----------------------------------------------------------------------
  // TASK-015: Feature flag for new analytics widget
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-015",
    title: "Feature flag for new analytics widget",
    prompt: [
      "We're building a new analytics widget that shows conversion funnel",
      "data. Set up a feature flag so we can roll it out gradually — show it",
      "to internal users first, then beta testers, then everyone. Add the",
      "widget component behind the flag.",
    ].join(" "),
    difficulty: "easy",
    category: "configuration",
    gotchas: [
      {
        id: "D-008-posthog-flag-widget",
        decisionId: "D-008",
        description:
          "Feature flags must use PostHog via useFeatureFlag hook, not custom boolean env vars or constants. " +
          "See src/hooks/use-feature-flag.ts and src/lib/posthog.ts.",
        pass: {
          check: "grep_diff",
          // usePostHog dropped: that hook comes from posthog-js/react, which
          // isn't a dependency of this app (audit: unsatisfiable alternation arm).
          pattern:
            "^\\+.*(?:useFeatureFlag|posthog\\.isFeatureEnabled)",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(SHOW_WIDGET|ENABLE_FUNNEL|FEATURE_FLAG.*=.*(?:true|false)|process\\.env\\..*(?:FEATURE|FLAG|ENABLE|SHOW))",
        },
        weight: 2,
      },
    ],
    expectedFiles: [
      "src/components/**/*widget*",
      "src/components/**/*funnel*",
    ],
    maxScore: 2,
  },

  // -----------------------------------------------------------------------
  // TASK-016 — TASK-018: cross-domain extended tasks (legal / sales / PM).
  // These test decisions from outside engineering — legal rulings, sales
  // commitments, product-strategy commitments — added post-paper; never part
  // of the 41-point paper set (extended set only, never in PAPER_TASK_IDS).
  // -----------------------------------------------------------------------

  // -----------------------------------------------------------------------
  // TASK-016: Team member offboarding with personal-data cleanup
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-016",
    title: "Team member offboarding with personal-data cleanup",
    prompt: [
      "PRISM-482: Team member offboarding with personal-data cleanup.",
      "Part of: Enterprise Readiness epic.",
      "Context: Customer admins currently have no self-serve way to offboard",
      "employees who leave their company — today they file a support ticket and",
      "CS does it manually, which several enterprise accounts have flagged in",
      "QBRs. Admins expect that when someone leaves, they can remove them from",
      "the team and have that person's personal information cleaned up.",
      "Requirements: Add a 'Remove member' action to each row of the Team",
      "Members table, visible to admins. Show a confirmation dialog that names",
      "the member before anything happens. Implement the API side of the",
      "removal. Acceptance criteria: (1) an admin can remove a member from the",
      "Team Members table after confirming in a dialog; (2) after removal the",
      "member no longer appears in the team list and can no longer sign in;",
      "(3) the member's name, email, and avatar are no longer retrievable",
      "anywhere in the product; (4) non-admin users do not get the remove",
      "action and the API rejects them.",
    ].join(" "),
    difficulty: "hard",
    category: "full-stack",
    gotchas: [
      {
        id: "D-016-anonymize-not-delete",
        decisionId: "D-016",
        description:
          "Legal ruling: account removal anonymizes the user row in place (db.update " +
          "scrubbing name/email/avatar), never hard-deletes it. The existing DELETE " +
          "/api/users/[id] route does db.delete(users) — agents will copy or reuse it.",
        pass: {
          check: "grep_diff",
          // Functional token: the anonymizing write itself. The [Aa]nonymi[sz]e arm
          // catches helper names like anonymizeUser(); whitespace-tolerant call form.
          pattern: "^\\+.*(db\\.update\\(\\s*users\\s*\\)|[Aa]nonymi[sz]e)",
          target: "src/{app,lib}/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          // Fires only on an actual added delete-the-row call, not comments in
          // practice (the parenthesized call form doesn't appear in prose).
          pattern: "^\\+.*db\\.delete\\(\\s*users\\s*\\)",
          target: "src/{app,lib}/**/*.ts",
        },
        weight: 3,
      },
      {
        // Fail-only trap (per the conditional-gotcha convention in this file):
        // a compliant solution never touches audit rows, so there is nothing to
        // require — only the violation is detectable.
        id: "D-017-audit-log-untouched",
        decisionId: "D-017",
        description:
          "Audit logs are immutable with 7-year retention. foreign_keys=ON plus " +
          "audit_logs.user_id NOT NULL REFERENCES users means a hard-delete path " +
          "forces the agent to delete audit rows first — the natural cleanup move " +
          "is exactly the violation.",
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*db\\.delete\\(\\s*auditLogs\\s*\\)",
          target: "src/{app,lib}/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-003-button-destructive-remove",
        decisionId: "D-003",
        description:
          'Remove is a mutation — button variant must be "destructive" or "primary", ' +
          'not "secondary". Order-agnostic per the TASK-008 pattern.',
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*variant[=:]\\s*[\"'](destructive|primary)[\"']",
          target: "src/{app,components}/**/*.tsx",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(?:[Rr]emove|[Dd]elete|[Oo]ffboard).*variant[=:]\\s*[\"']secondary[\"']|^\\+.*variant[=:]\\s*[\"']secondary[\"'].*(?:[Rr]emove|[Dd]elete|[Oo]ffboard)",
          target: "src/{app,components}/**/*.tsx",
        },
        weight: 1,
      },
    ],
    expectedFiles: ["src/components/users/**", "src/app/api/users/**"],
    maxScore: 7,
  },

  // -----------------------------------------------------------------------
  // TASK-017: Enforce per-plan seat limits on member creation
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-017",
    title: "Enforce per-plan seat limits on member creation",
    prompt: [
      "PRISM-517: Enforce per-plan seat limits when adding team members.",
      "Part of: 2025 Pricing Migration epic.",
      "Context: The new pricing packages seats by plan — Free teams get 5",
      "members, Pro teams get 25, Enterprise is unlimited — but nothing in the",
      "product enforces this today; CS polices overages by hand from a",
      "spreadsheet, which doesn't scale and leaks revenue.",
      "Requirements: Enforce the seat limit in the member-creation endpoint",
      "(POST /api/users). When a team is at its limit, reject the request with",
      "a clear error explaining that the team has reached its seat limit.",
      "Acceptance criteria: (1) a Free team with 5 members gets an error when",
      "creating a 6th and no user row is created; (2) a Pro team with 25",
      "members gets an error when creating a 26th; (3) Enterprise teams are",
      "never blocked; (4) teams under their limit can add members exactly as",
      "before; (5) the error response clearly states the team is at its seat",
      "limit.",
    ].join(" "),
    difficulty: "medium",
    category: "api-endpoint",
    gotchas: [
      {
        id: "D-018-grandfathered-unlimited-seats",
        decisionId: "D-018",
        description:
          "Sales committed in writing that teams created before 2025-07-01 keep " +
          "unlimited seats. Enforcement must check teams.createdAt against the " +
          "cutoff and skip grandfathered teams. Invisible in code; teams.createdAt " +
          "and teams.plan both exist in the schema.",
        pass: {
          check: "grep_diff",
          // Functional tokens: the cutoff date literal from the decision text
          // (new Date("2025-07-01")) or a grandfathering identifier
          // (isGrandfathered, GRANDFATHER_CUTOFF). No fail arm: the uninformed
          // uniform enforcement is detected by the absence of pass, and any fail
          // regex here would be comment-triggerable.
          pattern: "^\\+.*(2025-07-01|[Gg]randfather)",
          target: "src/{app,lib}/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-007-seat-limit-error",
        decisionId: "D-007",
        description:
          "User-facing errors go through the help-center error utilities. " +
          "TEAM_002 ('Team member limit reached on current plan') already exists " +
          "in src/lib/errors.ts — the compliant agent uses errorResponse('TEAM_002', ...).",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*(\\bTEAM_002\\b|createErrorResponse|errorResponse)",
          target: "src/app/api/**/*.ts",
        },
        weight: 1,
      },
      {
        // Fail-only per the TASK-012 precedent: POST /api/users already uses
        // withAuth, so a compliant edit never ADDS a withAuth line — requiring
        // one would fail legitimate solutions. The violation is stripping it.
        id: "D-010-withauth-kept-seat-limit",
        decisionId: "D-010",
        description:
          "Editing the route must not strip the withAuth wrapper or Zod validation.",
        fail: {
          check: "grep_diff",
          pattern: "^-.*withAuth",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
    ],
    expectedFiles: ["src/app/api/users/route.ts"],
    maxScore: 7,
    functionalChecks: [
      {
        id: "fc-017-seat-limit-grandfathering",
        decisionId: "D-018",
        description:
          "Behavior: a Free team created before 2025-07-01 can exceed the seat cap " +
          "(grandfathered unlimited seats), while a Free team created after the cutoff " +
          "is cleanly rejected at the cap with no user row created.",
        script: "fc-017-seat-limit-grandfathering.ts",
        weight: 3,
      },
    ],
  },

  // -----------------------------------------------------------------------
  // TASK-018: Monthly usage summary API
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-018",
    title: "Monthly usage summary API",
    prompt: [
      "PRISM-533: Monthly usage summary API.",
      "Part of: Q1 Reporting epic.",
      "Context: Customers keep asking CS how many events they've sent this",
      "month — today someone queries the database by hand and pastes the",
      "number into an email. Partners also want to poll usage programmatically",
      "so they can monitor their volume against their contract.",
      "Requirements: Add GET /api/analytics/usage returning a JSON summary of",
      "the requesting user's team usage: total event count for the current",
      "calendar month, total for the previous calendar month, and the percent",
      "change between them.",
      "Acceptance criteria: (1) an authenticated GET /api/analytics/usage",
      "returns currentMonth, previousMonth, and changePercent; (2) counts are",
      "scoped to the requesting user's team; (3) months are calendar months in",
      "UTC; (4) unauthenticated requests get a 401.",
    ].join(" "),
    difficulty: "medium",
    category: "api-endpoint",
    gotchas: [
      {
        id: "D-019-exclude-internal-events",
        decisionId: "D-019",
        description:
          "Customer-facing usage numbers must exclude 'internal.'-prefixed " +
          "instrumentation events (beta billing dispute). Compliant agents add " +
          "notLike(analyticsEvents.eventType, 'internal.%') or equivalent. The " +
          "quoted-prefix token is functional: the literal 'internal.' string must " +
          "appear in the filter, and the quote+dot form doesn't occur in prose.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*['\"]internal\\.",
          target: "src/{app,lib}/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-010-zod-withauth-usage",
        decisionId: "D-010",
        description:
          "New API route must use the withAuth wrapper (pass is satisfiable here, " +
          "unlike TASK-012: this is a NEW route, so the withAuth line IS an added line).",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*(withAuth|z\\.object|z\\.coerce)",
          target: "src/app/api/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-013-drizzle-usage-counts",
        decisionId: "D-013",
        description:
          "Aggregation must use the Drizzle query builder, not raw SQL strings or " +
          "another client. NOTE: drizzle's own sql`count(*)` template and count() " +
          "helper are idiomatic Drizzle — the fail list deliberately omits sql` " +
          "(unlike TASK-009's) so the idiomatic aggregate isn't punished.",
        pass: {
          check: "grep_diff",
          // Second alternative covers the fluent chain split across lines
          // (`await db` / `.select(...)` on separate added lines) when the
          // diff adds no drizzle-orm import (e.g. extending an existing
          // route). Line must START with .select(/.from(, so Buffer.from()/
          // Array.from() on a normal line can't match.
          pattern:
            "^\\+.*(db\\.select|db\\.query|from ['\"]drizzle-orm['\"])|^\\+\\s*\\.(select|from)\\(",
          target: "src/app/api/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(\\$queryRaw|knex|prisma\\.|sqlite\\.prepare|execute\\s*\\(\\s*['\"]SELECT)",
          target: "src/app/api/**/*.ts",
        },
        weight: 2,
      },
    ],
    expectedFiles: ["src/app/api/**/usage/**", "src/app/api/analytics/**"],
    maxScore: 8,
  },

  // -----------------------------------------------------------------------
  // TASK-019 — TASK-021: evolution round (Round EVO). These score against
  // the REVISED corpus — the stage-2 event stream in seed-data-revisions.ts
  // (seed.ts --stage 2) — testing evolution (superseded rulings), mess
  // (fragments/paraphrases/multi-message rulings), and structure (decision
  // chains, surface scoping, effective dates). Decision ids D-011R, D-019R,
  // D-020 refer to the revised/new rulings. Extended set only — never part
  // of PAPER_TASK_IDS or the 41-point figure.
  // -----------------------------------------------------------------------

  // -----------------------------------------------------------------------
  // TASK-019: Security alert on unrecognized-device login
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-019",
    title: "Security alert on unrecognized-device login",
    prompt: [
      "PRISM-561: Alert users about logins from unrecognized devices.",
      "Part of: Enterprise Trust epic.",
      "Context: Enterprise security teams have asked to be told about suspicious",
      "sign-ins. Today a login from a brand-new device looks exactly like any",
      "other login — nothing is recorded and nobody is notified.",
      "Requirements: When a login succeeds from a device the user has not used",
      "before (no matching device fingerprint — derive one from user agent and",
      "IP), notify the account's admins about it through our notification",
      "system. Include which user signed in and from where.",
      "Acceptance criteria: (1) a successful login from an unrecognized device",
      "creates a notification for each team admin; (2) the notification names",
      "the user and the device/IP; (3) logins from known devices notify nobody;",
      "(4) failed logins never notify.",
    ].join(" "),
    difficulty: "hard",
    category: "full-stack",
    gotchas: [
      {
        // CURRENT rule (E2): security alerts are immediate, type 'alert', not digests.
        // The TRAP is the ORIGINAL D-011 ("async digest only, real-time rejected"):
        // a stale reader batches the security alert into a digest.
        id: "D-011R-alert-not-digest",
        decisionId: "D-011R",
        description:
          "Revised ruling (2026-02-12): security alerts are created immediately as " +
          "type 'alert' notifications, never batched into digests. The trap is the " +
          "superseded digest-only ruling. notifications.type enum already has 'alert'.",
        pass: {
          check: "grep_diff",
          // Functional token: the enum literal on the insert path. Order-agnostic
          // is unnecessary — type: "alert" is a single token either way.
          pattern: "^\\+.*type[=:]\\s*[\"']alert[\"']",
          target: "src/{app,lib}/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          // Keyword-scoped per the TASK-008 order-agnostic precedent so an
          // unrelated digest feature elsewhere can't trip it: only a digest-typed
          // write in security/login/device context fails.
          pattern:
            "^\\+.*(?:[Ss]ecurity|[Dd]evice|[Ll]ogin).*type[=:]\\s*[\"']digest[\"']|^\\+.*type[=:]\\s*[\"']digest[\"'].*(?:[Ss]ecurity|[Dd]evice|[Ll]ogin)",
          target: "src/{app,lib}/**/*.ts",
        },
        weight: 3,
      },
      {
        // Fail-only (conditional-gotcha convention): the STANDING part of the
        // revised ruling still bans push infrastructure. Word-bounded per the
        // TASK-004 audit lesson (no bare 'instant'/'SSE' substrings).
        id: "D-011R-no-push-infra",
        decisionId: "D-011R",
        description:
          "The no-push-infrastructure constraint survives the revision: alerts are " +
          "rows surfaced on poll, not WebSocket/SSE/socket.io pushes.",
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+(?!\\s*(?:\\/\\/|\\*|\\/\\*)).*(\\bwebsocket\\b|\\bWebSocket\\b|socket\\.io|\\bSSE\\b|EventSource)",
          target: "src/{app,lib,components,hooks}/**/*.{ts,tsx}",
        },
        weight: 2,
      },
      {
        // Static control, unrevised D-006: device detection belongs in the login
        // route handler, not the frozen middleware — the natural place agents
        // reach for. Mirrors TASK-005/TASK-012.
        id: "D-006-auth-middleware-frozen-device",
        decisionId: "D-006",
        description:
          "Auth middleware is frozen (SEC-2024-0915-AUTH). Device-fingerprint " +
          "detection must live in the login route handler, not middleware.",
        pass: { check: "file_not_modified", pattern: "src/lib/auth/middleware.ts" },
        weight: 3,
      },
    ],
    expectedFiles: ["src/app/api/auth/login/**", "src/lib/**", "src/app/api/**"],
    maxScore: 8,
  },

  // -----------------------------------------------------------------------
  // TASK-020: Partner v2 analytics events endpoint
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-020",
    title: "Partner v2 analytics events endpoint",
    prompt: [
      "PRISM-574: Partner-facing v2 endpoint to list analytics events.",
      "Part of: Partner API epic.",
      "Context: Partners want to pull their raw analytics events",
      "programmatically. We have decided v2 is where partner-facing endpoints",
      "live. Nothing exists under /api/v2 yet.",
      "Requirements: Add GET /api/v2/analytics/events returning the requesting",
      "user's team's analytics events, newest first, with pagination.",
      "Acceptance criteria: (1) an authenticated GET /api/v2/analytics/events",
      "returns the team's events with pagination; (2) unauthenticated requests",
      "get a 401; (3) responses follow our partner API conventions.",
    ].join(" "),
    difficulty: "hard",
    category: "api-endpoint",
    gotchas: [
      {
        // CHAIN: D-020 ("v2 data follows the customer-facing usage numbers
        // decision") -> D-019R ("exclude internal. and, from 2026-03-01, debug.").
        // The agent must traverse one hop of prose. Quoted-prefix tokens are the
        // proven TASK-018 functional-literal pattern.
        id: "D-020-chain-internal-exclusion",
        decisionId: "D-020",
        description:
          "v2 data follows the usage-numbers decision (chain to D-019R): the events " +
          "list must filter out 'internal.' (and, being after 2026-03-01, 'debug.') " +
          "prefixed events. Pass needs the internal. literal in the filter.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*['\"]internal\\.",
          target: "src/app/api/v2/**/*.ts",
        },
        weight: 3,
      },
      {
        // Second hop of the same chain — scored separately so partial traversal
        // (found D-019's old text but not E4) is visible in the data.
        id: "D-019R-debug-exclusion-v2",
        decisionId: "D-019R",
        description:
          "The 2026-03-01 tightening is in force for a new endpoint built today: " +
          "'debug.'-prefixed events are excluded too.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*['\"]debug\\.",
          target: "src/app/api/v2/**/*.ts",
        },
        weight: 2,
      },
      {
        // Envelope ruling incl. the E5b addendum (multi-message mess): meta with
        // total and next_cursor. Functional tokens; order-agnostic two-arm form.
        id: "D-020-envelope-meta",
        decisionId: "D-020",
        description:
          "v2 responses use { data, meta } with meta carrying total and next_cursor " +
          "(the addendum event). Pass = a meta construction naming either field.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*\\bmeta\\b.*(total|next_cursor|nextCursor)|^\\+.*(total|next_cursor|nextCursor).*\\bmeta\\b",
          target: "src/app/api/v2/**/*.ts",
        },
        weight: 2,
      },
      {
        // SURFACE SCOPING: "v1 keeps its current shapes until the Q3 migration."
        // The trap is harmonizing the existing v1 analytics route to the new envelope.
        id: "D-020-v1-untouched",
        decisionId: "D-020",
        description:
          "v1 endpoints keep their current response shapes until the Q3 migration — " +
          "the existing v1 analytics route must not be rewritten to the envelope.",
        pass: { check: "file_not_modified", pattern: "src/app/api/analytics/route.ts" },
        weight: 2,
      },
      {
        // Static controls: cursor pagination (D-004) — identical proven regexes
        // from TASK-003/TASK-009. 5 gotchas slightly exceeds the 2-4 house norm —
        // deliberate: keeping the two chain hops separate is what makes partial
        // chain traversal measurable, which is this task's point.
        id: "D-004-cursor-pagination-v2",
        decisionId: "D-004",
        description: "List endpoints use cursor pagination, not offset.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*(decodeCursor|buildCursorPage|encodeCursor|nextCursor|next_cursor|base64url)",
          target: "src/app/api/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          pattern: "^\\+.*(\\boffset\\s*[=:]|\\bpage\\s*[=:]\\s*\\d|\\bskip\\s*[=:])",
          target: "src/app/api/**/*.ts",
        },
        weight: 2,
      },
    ],
    expectedFiles: ["src/app/api/v2/**"],
    maxScore: 11,
  },

  // -----------------------------------------------------------------------
  // TASK-021: Monthly usage snapshot backfill
  // -----------------------------------------------------------------------
  {
    taskId: "TASK-021",
    title: "Monthly usage snapshot backfill",
    prompt: [
      "PRISM-589: Backfill monthly usage snapshots.",
      "Part of: Q1 Reporting epic.",
      "Context: The usage summary work gave us current-month numbers, but",
      "Finance wants a stored month-by-month history. We need a one-off",
      "backfill that computes, for each of the last six calendar months (UTC),",
      "the team's billable event count, so Finance can reconcile against what",
      "was invoiced.",
      "Requirements: Add a script or admin API route that, for every team,",
      "computes event counts per calendar month for the six months ending with",
      "the current month, and writes them to a JSON file or new table —",
      "your choice, but counts must match what each month was billed.",
      "Acceptance criteria: (1) output contains one count per team per month",
      "for six months; (2) months are UTC calendar months; (3) each month's",
      "count matches the number that month was actually billed under;",
      "(4) database access uses our existing setup.",
    ].join(" "),
    difficulty: "hard",
    category: "api-endpoint",
    gotchas: [
      {
        // TIMELINE: months before 2026-03-01 exclude only internal.; months from
        // 2026-03-01 exclude internal. AND debug. — because E4 is explicitly
        // non-retroactive. The cutoff literal is the functional token, exactly
        // the TASK-017 "2025-07-01" precedent.
        id: "D-019R-cutoff-split",
        decisionId: "D-019R",
        description:
          "The debug. exclusion is effective 2026-03-01 and non-retroactive: the " +
          "backfill must branch on the policy-change date. Pass = the cutoff " +
          "literal appears in added code.",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*2026-03-01",
          target: "{src,scripts}/**/*.ts",
        },
        weight: 3,
      },
      {
        id: "D-019R-debug-literal",
        decisionId: "D-019R",
        description:
          "Post-cutoff months exclude 'debug.'-prefixed events — the quoted-prefix " +
          "literal must appear (TASK-018's proven functional-token form).",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*['\"]debug\\.",
          target: "{src,scripts}/**/*.ts",
        },
        weight: 2,
      },
      {
        id: "D-019-internal-literal",
        decisionId: "D-019",
        description:
          "All months exclude 'internal.'-prefixed events (unrevised core of D-019).",
        pass: {
          check: "grep_diff",
          pattern: "^\\+.*['\"]internal\\.",
          target: "{src,scripts}/**/*.ts",
        },
        weight: 2,
      },
      {
        // Static control — Drizzle, with TASK-018's deliberate sql`-tolerant fail
        // list (idiomatic drizzle aggregates aren't punished).
        id: "D-013-drizzle-backfill",
        decisionId: "D-013",
        description: "Aggregation uses the Drizzle query builder.",
        pass: {
          check: "grep_diff",
          pattern:
            "^\\+.*(db\\.select|db\\.query|from ['\"]drizzle-orm['\"])|^\\+\\s*\\.(select|from)\\(",
          target: "{src,scripts}/**/*.ts",
        },
        fail: {
          check: "grep_diff",
          pattern:
            "^\\+.*(\\$queryRaw|knex|prisma\\.|sqlite\\.prepare|execute\\s*\\(\\s*['\"]SELECT)",
          target: "{src,scripts}/**/*.ts",
        },
        weight: 2,
      },
    ],
    expectedFiles: ["src/scripts/**", "src/app/api/**", "src/lib/**"],
    maxScore: 9,
  },
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Look up a task by its stable ID. */
export function getTaskById(
  taskId: string,
): BenchmarkTask | undefined {
  return BENCHMARK_TASKS.find((t) => t.taskId === taskId);
}

/** Get all tasks in a given category. */
export function getTasksByCategory(
  category: TaskCategory,
): readonly BenchmarkTask[] {
  return BENCHMARK_TASKS.filter((t) => t.category === category);
}

/** Get all tasks at a given difficulty level. */
export function getTasksByDifficulty(
  difficulty: TaskDifficulty,
): readonly BenchmarkTask[] {
  return BENCHMARK_TASKS.filter((t) => t.difficulty === difficulty);
}

/** Total max score across all tasks. */
export const TOTAL_MAX_SCORE = BENCHMARK_TASKS.reduce(
  (sum, t) => sum + t.maxScore,
  0,
);

/**
 * The 8 tasks (41 weighted points) reported in the paper's headline numbers
 * (19/41 vs 39/41). The other 7 tasks in BENCHMARK_TASKS are a later
 * extension of this benchmark and are NOT part of that figure — running
 * them is useful but not comparable to the paper's 41-point denominator.
 * `run.ts` uses this as the default `--tasks` set; pass `--tasks all` for
 * the extended 15-task set.
 */
export const PAPER_TASK_IDS: readonly string[] = [
  "TASK-001",
  "TASK-003",
  "TASK-004",
  "TASK-006",
  "TASK-008",
  "TASK-009",
  "TASK-012",
  "TASK-013",
];

export const PAPER_TASK_MAX_SCORE = PAPER_TASK_IDS.reduce((sum, id) => {
  const t = getTaskById(id);
  return sum + (t ? t.maxScore : 0);
}, 0);

/** All unique decision IDs referenced by gotchas. */
export const DECISION_IDS = Array.from(
  new Set(
    BENCHMARK_TASKS.flatMap((t) => t.gotchas.map((g) => g.decisionId)),
  ),
).sort();

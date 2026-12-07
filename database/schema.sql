-- =============================================================================
-- Money Tracker — Canonical Relational Database Schema
-- Compatible with SQLite (Expo SQLite / SQLCipher) and PostgreSQL (minor type mapping)
-- Monetary amounts are stored as INTEGER minor units (e.g., VND whole integers)
-- to guarantee exact financial arithmetic with zero floating-point drift.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Financial Accounts
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    bank_code TEXT,                                -- e.g. 'VCB', 'MB', 'TCB', 'BIDV', 'VTB', 'TPB', 'VPB', 'ACB', NULL for cash
    account_type TEXT NOT NULL CHECK (
        account_type IN ('bank', 'cash', 'credit_card', 'e_wallet', 'savings')
    ),
    currency TEXT NOT NULL DEFAULT 'VND',
    masked_number TEXT,                            -- e.g. 'xxxx1234' (never store full PAN/CVV)
    opening_balance INTEGER NOT NULL DEFAULT 0,
    balance_source TEXT NOT NULL DEFAULT 'manual' CHECK (
        balance_source IN ('manual', 'open_banking_synced', 'simulated')
    ),
    synced_balance INTEGER,                        -- optional balance reported by bank notification or Open Banking API
    last_synced_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'manual' CHECK (
        sync_status IN ('manual', 'connected', 'expired', 'error', 'simulated')
    ),
    color TEXT NOT NULL DEFAULT '#0F172A',
    icon TEXT NOT NULL DEFAULT 'landmark',
    include_in_net_worth INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 2. Categories & Subcategories
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_id TEXT REFERENCES categories(id) ON DELETE CASCADE,
    applies_to TEXT NOT NULL CHECK (applies_to IN ('expense', 'income', 'transfer')),
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);

-- 3. Transactions (Ledger Entries)
CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    kind TEXT NOT NULL CHECK (
        kind IN (
            'expense',
            'income',
            'internal_transfer',
            'external_transfer',
            'credit_card_payment',
            'refund',
            'cash_withdrawal'
        )
    ),
    direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
    amount INTEGER NOT NULL CHECK (amount > 0),    -- Always positive; direction determines sign
    currency TEXT NOT NULL DEFAULT 'VND',
    occurred_at TEXT NOT NULL,                     -- ISO-8601 UTC timestamp

    -- Merchant & Raw Bank Metadata
    merchant TEXT NOT NULL DEFAULT '',
    raw_description TEXT NOT NULL DEFAULT '',
    reference_id TEXT,                             -- Bank reference / FT number when present

    -- Categorization & Confidence
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    subcategory_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    category_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        category_status IN ('pending', 'confirmed', 'auto_confirmed')
    ),
    suggested_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    suggestion_confidence REAL,                    -- 0.0 to 1.0
    suggestion_reason TEXT,

    -- Transfer Linking (Invariant: internal transfers always have 2 linked rows)
    transfer_group_id TEXT,
    counterparty_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,

    -- Rich Context
    note TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    location_label TEXT,
    linked_contact TEXT,

    -- Provenance & Deduplication
    source TEXT NOT NULL DEFAULT 'manual' CHECK (
        source IN (
            'manual',
            'android_notification',
            'ios_shortcut',
            'csv_import',
            'open_banking',
            'simulated_notification'
        )
    ),
    fingerprint TEXT NOT NULL,                     -- SHA/FNV normalized dedup key
    is_reconciled INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tx_account_date ON transactions(account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_occurred_at ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions(category_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tx_transfer_group ON transactions(transfer_group_id) WHERE transfer_group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_fingerprint ON transactions(fingerprint);
CREATE INDEX IF NOT EXISTS idx_tx_ref_account ON transactions(account_id, reference_id) WHERE reference_id IS NOT NULL;

-- 4. Transaction Attachments (Receipts)
CREATE TABLE IF NOT EXISTS transaction_attachments (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    local_uri TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

-- 5. Learned & Custom Categorization Rules
CREATE TABLE IF NOT EXISTS categorization_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    match_type TEXT NOT NULL CHECK (match_type IN ('contains', 'exact', 'regex', 'starts_with')),
    pattern TEXT NOT NULL,
    direction_filter TEXT CHECK (direction_filter IN ('inflow', 'outflow')),
    target_category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    target_subcategory_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    target_kind TEXT CHECK (
        target_kind IN (
            'expense',
            'income',
            'internal_transfer',
            'external_transfer',
            'credit_card_payment',
            'refund',
            'cash_withdrawal'
        )
    ),
    priority INTEGER NOT NULL DEFAULT 100,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    hit_count INTEGER NOT NULL DEFAULT 0,
    created_from_user_correction INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 6. Budgets
CREATE TABLE IF NOT EXISTS budgets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'custom')),
    category_id TEXT REFERENCES categories(id) ON DELETE CASCADE, -- NULL = overall spending budget
    amount_limit INTEGER NOT NULL CHECK (amount_limit > 0),
    currency TEXT NOT NULL DEFAULT 'VND',
    start_date TEXT,                               -- Required for custom period
    end_date TEXT,                                 -- Required for custom period
    alert_thresholds_json TEXT NOT NULL DEFAULT '[50, 80, 100]',
    alerts_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 7. Anomaly Detection Configuration & Alerts
CREATE TABLE IF NOT EXISTS anomaly_config (
    id TEXT PRIMARY KEY DEFAULT 'default',
    enabled INTEGER NOT NULL DEFAULT 1,
    daily_spike_multiplier REAL NOT NULL DEFAULT 2.5,
    single_tx_threshold INTEGER NOT NULL DEFAULT 1500000,
    category_spike_multiplier REAL NOT NULL DEFAULT 1.8,
    burst_window_minutes INTEGER NOT NULL DEFAULT 90,
    burst_count_threshold INTEGER NOT NULL DEFAULT 3,
    burst_min_total INTEGER NOT NULL DEFAULT 1000000,
    quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
    quiet_hours_end TEXT NOT NULL DEFAULT '07:30',
    excluded_category_ids_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS anomaly_alerts (
    id TEXT PRIMARY KEY,
    alert_type TEXT NOT NULL CHECK (
        alert_type IN ('daily_spike', 'single_large_tx', 'category_spike', 'burst_activity')
    ),
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'high')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    observed_amount INTEGER NOT NULL,
    baseline_amount INTEGER NOT NULL,
    related_transaction_ids_json TEXT NOT NULL DEFAULT '[]',
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    detected_at TEXT NOT NULL,
    dismissed_at TEXT
);

-- 8. Ingestion Sources & Allowlisted Notification Apps
CREATE TABLE IF NOT EXISTS ingestion_sources (
    id TEXT PRIMARY KEY,
    provider_type TEXT NOT NULL CHECK (
        provider_type IN ('android_notification_app', 'open_banking_provider', 'ios_shortcut', 'email_forward')
    ),
    identifier TEXT NOT NULL,                      -- e.g. Android package 'com.VCB' or aggregator account ID
    display_name TEXT NOT NULL,
    linked_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    is_enabled INTEGER NOT NULL DEFAULT 0,
    sync_cursor TEXT,
    last_event_at TEXT,
    status TEXT NOT NULL DEFAULT 'inactive',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 9. Security Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,                          -- e.g. 'ACCOUNT_CREATED', 'CSV_IMPORTED', 'DATA_EXPORTED', 'VAULT_UNLOCKED'
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);

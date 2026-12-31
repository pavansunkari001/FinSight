export const ROLES = {
  OWNER: 'owner',
  ADMIN: 'admin',
  ACCOUNTANT: 'accountant',
  ANALYST: 'analyst',
};

export const ROLE_VALUES = Object.values(ROLES);

export const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  accountant: 'Accountant',
  analyst: 'Financial Analyst',
};

export const ROLE_PERMISSIONS = {
  owner: [
    'organization:read',
    'organization:update',
    'members:read',
    'members:manage',
    'transactions:read',
    'transactions:write',
    'transactions:delete',
    'invoices:read',
    'invoices:write',
    'invoices:delete',
    'documents:read',
    'documents:write',
    'documents:delete',
    'reports:read',
    'reports:generate',
    'anomalies:read',
    'anomalies:review',
    'ai:use',
    'audit:read',
  ],
  admin: [
    'organization:read',
    'organization:update',
    'members:read',
    'members:manage',
    'transactions:read',
    'transactions:write',
    'transactions:delete',
    'invoices:read',
    'invoices:write',
    'invoices:delete',
    'documents:read',
    'documents:write',
    'documents:delete',
    'reports:read',
    'reports:generate',
    'anomalies:read',
    'anomalies:review',
    'ai:use',
    'audit:read',
  ],
  accountant: [
    'organization:read',
    'transactions:read',
    'transactions:write',
    'transactions:delete',
    'invoices:read',
    'invoices:write',
    'invoices:delete',
    'documents:read',
    'documents:write',
    'documents:delete',
    'reports:read',
    'reports:generate',
    'anomalies:read',
    'anomalies:review',
    'ai:use',
  ],
  analyst: [
    'organization:read',
    'transactions:read',
    'invoices:read',
    'documents:read',
    'reports:read',
    'reports:generate',
    'anomalies:read',
    'ai:use',
  ],
};

export const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'];

export const AUDIT_ACTIONS = {
  ORG_REGISTERED: 'ORG_REGISTERED',
  ORG_UPDATED: 'ORG_UPDATED',
  USER_LOGIN: 'USER_LOGIN',
  USER_LOGIN_FAILED: 'USER_LOGIN_FAILED',
  USER_LOGOUT: 'USER_LOGOUT',
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  PASSWORD_RESET_REQUESTED: 'PASSWORD_RESET_REQUESTED',
  PASSWORD_RESET_COMPLETED: 'PASSWORD_RESET_COMPLETED',
  MEMBER_ADDED: 'MEMBER_ADDED',
  MEMBER_UPDATED: 'MEMBER_UPDATED',
  PERMISSION_CHANGED: 'PERMISSION_CHANGED',
  TRANSACTION_CREATED: 'TRANSACTION_CREATED',
  TRANSACTION_UPDATED: 'TRANSACTION_UPDATED',
  TRANSACTION_DELETED: 'TRANSACTION_DELETED',
  TRANSACTIONS_IMPORTED: 'TRANSACTIONS_IMPORTED',
  INVOICE_CREATED: 'INVOICE_CREATED',
  INVOICE_UPDATED: 'INVOICE_UPDATED',
  INVOICE_DELETED: 'INVOICE_DELETED',
  DOCUMENT_UPLOADED: 'DOCUMENT_UPLOADED',
  DOCUMENT_DELETED: 'DOCUMENT_DELETED',
  DOCUMENT_REPROCESSED: 'DOCUMENT_REPROCESSED',
  ANOMALY_REVIEWED: 'ANOMALY_REVIEWED',
  REPORT_GENERATED: 'REPORT_GENERATED',
};

export const DOCUMENT_TYPES = [
  'bank_statement',
  'purchase_invoice',
  'sales_invoice',
  'profit_loss',
  'balance_sheet',
  'cash_flow_statement',
  'financial_report',
  'supplier_document',
  'other',
];

export const DOCUMENT_STATUSES = [
  'pending',
  'processing',
  'extracted',
  'completed',
  'failed',
];

export const INVOICE_DIRECTIONS = ['sales', 'purchase'];

export const INVOICE_STATUSES = [
  'draft',
  'unpaid',
  'partially_paid',
  'paid',
  'overdue',
  'cancelled',
];

export const TRANSACTION_TYPES = ['income', 'expense', 'transfer', 'refund'];

export const TRANSACTION_CATEGORIES = [
  'sales',
  'marketing',
  'rent',
  'salaries',
  'utilities',
  'transport',
  'software',
  'equipment',
  'inventory',
  'taxes',
  'other',
];

export const PAYMENT_METHODS = ['bank_transfer', 'upi', 'card', 'cash', 'cheque', 'other'];

export const TRANSACTION_SOURCES = ['manual', 'csv_import', 'invoice', 'document'];

export const AUTH_COOKIE_NAME = 'finsight_token';

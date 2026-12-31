/**
 * Fictional demo data seeder for FinSight AI (clearly marked synthetic data).
 * Usage:
 *   cd ~/Desktop/finsight/server
 *   node src/scripts/seedDemoData.js
 *
 * Optionally pass an existing user email to seed transactions into their org:
 *   node src/scripts/seedDemoData.js owner@yourcompany.com
 */
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { Transaction } from '../models/Transaction.js';
import { Invoice } from '../models/Invoice.js';
import { generateTransactionCode } from '../services/finance/transactionService.js';
import { toDecimalString } from '../utils/money.js';

const DEMO_EMAIL = 'demo.owner@novacraft-demo.in';
const DEMO_PASSWORD = 'DemoUser#2026';

const CUSTOMERS = [
  'Tata Retail Mart',
  'BlueDart Logistics Ltd',
  'Kaveri Textiles Pvt Ltd',
  'Orion Healthcare Systems',
  'Metro Mart India',
  'Vertex Digital Media',
  'Sunbeam Foods Co',
  'Pinnacle Infra Group',
  'Zest Fitness Studios',
  'Indigo Hospitality',
];

const SUPPLIERS = [
  'AWS India Cloud Services',
  'Prime Workspace Properties',
  'Bharat Power Utilities',
  'SwiftCargo Freight',
  'Apex Hardware Distributors',
  'GrowthPulse Marketing LLP',
  'Zoho Business Suite',
  'Delta Packaging Supplies',
  'NSDL Tax Services',
  'CityLine Telecom',
];

const monthsAgoDate = (monthsAgo, day = 15) => {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, Math.min(day, 27)));
  return d;
};

const buildSampleTransactions = (organizationId, userId, currency = 'INR') => {
  const items = [];
  const push = (monthsAgo, day, type, amount, category, counterparty, description, paymentMethod = 'bank_transfer', ref = '') => {
    const transactionDate = monthsAgoDate(monthsAgo, day);
    items.push({
      organizationId,
      transactionId: generateTransactionCode(transactionDate),
      type,
      amount: mongoose.Types.Decimal128.fromString(toDecimalString(amount)),
      currency,
      category,
      counterparty,
      description: `[DEMO] ${description}`,
      transactionDate,
      paymentMethod,
      referenceNumber: ref,
      source: 'manual',
      createdBy: userId,
    });
  };

  // 6 months of realistic business activity (66 transactions total)
  for (let m = 5; m >= 0; m -= 1) {
    const growthFactor = 1 + (5 - m) * 0.06;
    // Monthly sales revenue (4 customer payments per month)
    push(m, 3, 'income', Math.round(185000 * growthFactor), 'sales', CUSTOMERS[(m + 0) % CUSTOMERS.length], 'Enterprise supply contract', 'bank_transfer', `SAL-${m}01`);
    push(m, 10, 'income', Math.round(124000 * growthFactor), 'sales', CUSTOMERS[(m + 2) % CUSTOMERS.length], 'Monthly retainer billing', 'bank_transfer', `SAL-${m}02`);
    push(m, 17, 'income', Math.round(92500 * growthFactor), 'sales', CUSTOMERS[(m + 4) % CUSTOMERS.length], 'Wholesale order dispatch', 'upi', `SAL-${m}03`);
    push(m, 23, 'income', Math.round(68000 * growthFactor), 'sales', CUSTOMERS[(m + 7) % CUSTOMERS.length], 'Service & support invoice', 'bank_transfer', `SAL-${m}04`);

    // Monthly core operating expenses
    push(m, 1, 'expense', 65000, 'rent', SUPPLIERS[1], 'Office & warehouse lease', 'bank_transfer', `RNT-${m}01`);
    push(m, 2, 'expense', 148000 + (m === 0 ? 12000 : 0), 'salaries', 'Internal Payroll', 'Monthly team salaries', 'bank_transfer', `PAY-${m}01`);
    push(m, 8, 'expense', 18500 + m * 600, 'utilities', SUPPLIERS[2], 'Electricity & water charges', 'upi', `UTL-${m}01`);
    push(m, 12, 'expense', 24000 + (m === 0 ? 19500 : 0), 'marketing', SUPPLIERS[5], 'Digital campaigns & ads', 'card', `MKT-${m}01`);
    push(m, 14, 'expense', 11200, 'software', SUPPLIERS[6], 'SaaS CRM & accounting suite', 'card', `SOF-${m}01`);
    push(m, 19, 'expense', 16800 + (m % 2 === 0 ? 4500 : 0), 'transport', SUPPLIERS[3], 'Freight & last-mile delivery', 'bank_transfer', `TRN-${m}01`);
    push(m, 25, 'expense', 32000, 'inventory', SUPPLIERS[7], 'Raw material restocking', 'bank_transfer', `INV-${m}01`);
  }

  // Intentional anomalies / unusual transactions & refund for Phase 9 testing
  push(0, 11, 'expense', 142000, 'equipment', SUPPLIERS[4], 'Unusually large server rack purchase', 'bank_transfer', 'ANM-EQ-01');
  push(0, 14, 'expense', 48500, 'software', SUPPLIERS[0], 'Duplicate cloud invoice payment (review)', 'card', 'DUP-CLD-01');
  push(0, 14, 'expense', 48500, 'software', SUPPLIERS[0], 'Duplicate cloud invoice payment (review)', 'card', 'DUP-CLD-02');
  push(1, 16, 'refund', 15400, 'sales', CUSTOMERS[3], 'Partial credit note refund', 'bank_transfer', 'REF-001');
  push(0, 6, 'expense', 38000, 'taxes', SUPPLIERS[8], 'Quarterly GST remittance', 'bank_transfer', 'TAX-Q4');
  push(2, 20, 'transfer', 50000, 'other', 'HDFC Treasury Account', 'Internal working capital transfer', 'bank_transfer', 'TRF-001');

  return items;
};

const run = async () => {
  const connected = await connectDB();
  if (!connected) {
    console.error('❌ Cannot seed without a valid MongoDB Atlas connection.');
    process.exit(1);
  }

  const targetEmail = process.argv[2]?.trim().toLowerCase();
  let user;
  let org;

  if (targetEmail) {
    user = await User.findOne({ email: targetEmail });
    if (!user) {
      console.error(`❌ User not found: ${targetEmail}`);
      await disconnectDB();
      process.exit(1);
    }
    org = await Organization.findById(user.organizationId);
  } else {
    user = await User.findOne({ email: DEMO_EMAIL });
    if (!user) {
      org = await Organization.create({
        name: 'NovaCraft Solutions (Demo)',
        slug: `novacraft-demo-${Date.now().toString(36)}`,
        industry: 'Wholesale & Tech Services',
        currency: 'INR',
      });
      const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
      user = await User.create({
        organizationId: org._id,
        name: 'Aarav Demo Owner',
        email: DEMO_EMAIL,
        passwordHash,
        role: 'owner',
        jobTitle: 'Founder',
      });
      org.ownerId = user._id;
      await org.save();
      console.log(`✅ Created demo org: ${org.name}`);
      console.log(`   Login Email:    ${DEMO_EMAIL}`);
      console.log(`   Login Password: ${DEMO_PASSWORD}`);
    } else {
      org = await Organization.findById(user.organizationId);
    }
  }

  const existingDemoCount = await Transaction.countDocuments({
    organizationId: org._id,
    description: /^\[DEMO\]/,
  });

  if (existingDemoCount > 0) {
    console.log(`ℹ️  Organization "${org.name}" already has ${existingDemoCount} demo transactions. Skipping duplicate seed.`);
  } else {
    const batch = buildSampleTransactions(org._id, user._id, org.currency);
    await Transaction.insertMany(batch);
    console.log(`✅ Seeded ${batch.length} fictional INR sample transactions into "${org.name}".`);
  }

  const existingInvCount = await Invoice.countDocuments({
    organizationId: org._id,
    notes: /^\[DEMO\]/,
  });

  if (existingInvCount > 0) {
    console.log(`ℹ️  Organization "${org.name}" already has ${existingInvCount} demo invoices. Skipping.`);
  } else {
    const dec = (n) => mongoose.Types.Decimal128.fromString(toDecimalString(n));
    const offsetDays = (days) => {
      const d = new Date();
      d.setUTCHours(0, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() + days);
      return d;
    };
    const year = new Date().getUTCFullYear();
    const invBatch = [];
    const addInv = (num, direction, partyName, issueOffset, dueOffset, subtotal, tax, paid, status) => {
      const total = subtotal + tax;
      invBatch.push({
        organizationId: org._id,
        invoiceNumber: num,
        direction,
        partyName,
        partyEmail: `accounts@${partyName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)}.example`,
        issueDate: offsetDays(issueOffset),
        dueDate: offsetDays(dueOffset),
        currency: org.currency,
        lineItems: [
          {
            description: `${direction === 'sales' ? 'Services & Products' : 'Supplier Billing'} (${num})`,
            quantity: 1,
            unitPrice: dec(subtotal),
            lineTotal: dec(subtotal),
          },
        ],
        subtotal: dec(subtotal),
        taxAmount: dec(tax),
        totalAmount: dec(total),
        amountPaid: dec(paid),
        status,
        notes: '[DEMO] Fictional sample invoice for FinSight AI testing.',
        createdBy: user._id,
      });
    };

    // 12 Customer Sales Invoices (paid, unpaid, partially_paid, overdue, draft)
    CUSTOMERS.forEach((c, i) => {
      const base = 65000 + i * 14500;
      const tax = Math.round(base * 0.18);
      if (i < 4) addInv(`INV-${year}-D${String(i + 1).padStart(3, '0')}`, 'sales', c, -60 + i * 5, -30 + i * 5, base, tax, base + tax, 'paid');
      else if (i < 7) addInv(`INV-${year}-D${String(i + 1).padStart(3, '0')}`, 'sales', c, -45, -18 + (i - 4) * 5, base, tax, 0, 'unpaid'); // overdue
      else if (i === 7) addInv(`INV-${year}-D${String(i + 1).padStart(3, '0')}`, 'sales', c, -35, -8, base, tax, Math.round(base * 0.4), 'partially_paid'); // overdue partial
      else if (i === 8) addInv(`INV-${year}-D${String(i + 1).padStart(3, '0')}`, 'sales', c, -5, 25, base, tax, 0, 'unpaid');
      else addInv(`INV-${year}-D${String(i + 1).padStart(3, '0')}`, 'sales', c, -2, 28, base, tax, 0, 'draft');
    });
    addInv(`INV-${year}-D011`, 'sales', CUSTOMERS[0], -20, 10, 185000, 33300, 100000, 'partially_paid');
    addInv(`INV-${year}-D012`, 'sales', CUSTOMERS[4], -50, -22, 112000, 20160, 0, 'unpaid'); // overdue

    // 10 Supplier Purchase Bills
    SUPPLIERS.forEach((s, i) => {
      const base = 18000 + i * 7500;
      const tax = Math.round(base * 0.18);
      if (i < 5) addInv(`BILL-${year}-D${String(i + 1).padStart(3, '0')}`, 'purchase', s, -40, -10, base, tax, base + tax, 'paid');
      else if (i < 7) addInv(`BILL-${year}-D${String(i + 1).padStart(3, '0')}`, 'purchase', s, -30, -5 + (i - 5) * 2, base, tax, 0, 'unpaid'); // overdue payable
      else addInv(`BILL-${year}-D${String(i + 1).padStart(3, '0')}`, 'purchase', s, -5, 18, base, tax, 0, 'unpaid');
    });

    await Invoice.insertMany(invBatch);
    console.log(`✅ Seeded ${invBatch.length} fictional sample invoices (customers & suppliers).`);
  }

  await disconnectDB();
};

run().catch((err) => {
  console.error('❌ Seed error:', err);
  process.exit(1);
});

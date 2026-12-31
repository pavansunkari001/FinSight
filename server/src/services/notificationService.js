import { Notification } from '../models/Notification.js';
import { getOverdueInvoices } from './finance/invoiceService.js';

export const createNotification = async ({
  organizationId,
  type,
  severity = 'info',
  title,
  message,
  resourceType = null,
  resourceId = null,
  dedupKey = null,
}) => {
  try {
    if (dedupKey) {
      return await Notification.findOneAndUpdate(
        { organizationId, dedupKey },
        {
          $setOnInsert: {
            organizationId,
            type,
            severity,
            title,
            message,
            resourceType,
            resourceId: resourceId ? String(resourceId) : null,
            dedupKey,
            isRead: false,
          },
        },
        { upsert: true, new: true }
      );
    }
    return await Notification.create({
      organizationId,
      type,
      severity,
      title,
      message,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
    });
  } catch (err) {
    if (err.code === 11000) return null;
    console.warn('⚠️  Notification write failed:', err.message);
    return null;
  }
};

export const syncOverdueInvoiceNotifications = async (organizationId) => {
  const overdue = await getOverdueInvoices(organizationId);
  for (const inv of overdue.invoices.slice(0, 15)) {
    await createNotification({
      organizationId,
      type: 'overdue_invoice',
      severity: inv.daysOverdue >= 15 ? 'critical' : 'warning',
      title: `Overdue Invoice: ${inv.invoiceNumber}`,
      message: `${inv.partyName} has ${inv.currency} ${inv.balanceDue.toFixed(2)} overdue by ${inv.daysOverdue} day(s).`,
      resourceType: 'Invoice',
      resourceId: inv.id,
      dedupKey: `overdue:${inv.id}:${new Date().toISOString().slice(0, 10)}`,
    });
  }
};

export const listNotifications = async (organizationId, { unreadOnly = false, limit = 50 } = {}) => {
  const filter = { organizationId };
  if (unreadOnly) filter.isRead = false;

  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(Math.min(100, limit)).lean(),
    Notification.countDocuments({ organizationId, isRead: false }),
  ]);

  return {
    notifications: items.map((n) => ({
      id: n._id.toString(),
      type: n.type,
      severity: n.severity,
      title: n.title,
      message: n.message,
      resourceType: n.resourceType,
      resourceId: n.resourceId,
      isRead: n.isRead,
      readAt: n.readAt,
      createdAt: n.createdAt,
    })),
    unreadCount,
  };
};

export const markNotificationRead = async (organizationId, id) => {
  return Notification.findOneAndUpdate(
    { _id: id, organizationId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
};

export const markAllNotificationsRead = async (organizationId) => {
  const res = await Notification.updateMany(
    { organizationId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { modifiedCount: res.modifiedCount };
};

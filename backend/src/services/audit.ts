import db from '../config/db.js';

export async function logAudit(params: {
  actorType: 'admin' | 'employee' | 'system';
  actorId?: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  details?: Record<string, any>;
  ipAddress?: string;
}) {
  try {
    await db('audit_logs').insert({
      actor_type: params.actorType,
      actor_id: params.actorId ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details_json: params.details ? JSON.stringify(params.details) : null,
      ip_address: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

export async function createNotification(params: {
  recipientType: 'admin' | 'employee';
  recipientId?: number | null;
  category: string;
  title: string;
  message: string;
  link?: string;
}) {
  try {
    await db('notifications').insert({
      recipient_type: params.recipientType,
      recipient_id: params.recipientId ?? null,
      category: params.category,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
    });
  } catch (err) {
    console.error('Notification error:', err);
  }
}

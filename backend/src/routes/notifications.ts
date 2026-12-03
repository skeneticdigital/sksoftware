import { Router } from 'express';
import db from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  const q = db('notifications').where({ recipient_type: req.user!.userType });
  if (req.user!.userType === 'employee') {
    q.where({ recipient_id: req.user!.id });
  } else {
    q.where((qb) => qb.whereNull('recipient_id').orWhere('recipient_id', req.user!.id));
  }
  const notifications = await q.orderBy('created_at', 'desc').limit(50);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  res.json({ notifications, unreadCount });
});

router.put('/:id/read', authenticate, async (req, res) => {
  await db('notifications').where({ id: Number(req.params.id) }).update({ is_read: true });
  res.json({ message: 'Marked as read' });
});

router.put('/read-all', authenticate, async (req, res) => {
  const q = db('notifications').where({ recipient_type: req.user!.userType });
  if (req.user!.userType === 'employee') q.where({ recipient_id: req.user!.id });
  await q.update({ is_read: true });
  res.json({ message: 'All notifications marked as read' });
});

export default router;

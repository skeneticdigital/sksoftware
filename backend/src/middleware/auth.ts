import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import db from '../config/db.js';

export interface AuthUser {
  id: number;
  email: string;
  userType: 'admin' | 'employee';
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      employeePermissions?: {
        work_monitoring_enabled: boolean;
        task_monitoring_enabled: boolean;
        can_view_exam_results: boolean;
      };
    }
  }
}

export function signToken(payload: AuthUser): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as any });
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.userType !== 'admin') {
    return res.status(403).json({ error: 'Admin authorization required' });
  }
  const admin = await db('admins').where({ id: req.user.id, is_active: true }).first();
  if (!admin) {
    return res.status(403).json({ error: 'Admin account is inactive or not found' });
  }
  next();
}

export async function requireEmployee(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.userType !== 'employee') {
    return res.status(403).json({ error: 'Employee authorization required' });
  }
  const emp = await db('employees').where({ id: req.user.id }).first();
  if (!emp || emp.status === 'inactive') {
    return res.status(403).json({ error: 'Employee account is inactive' });
  }
  const perms = await db('employee_permissions').where({ employee_id: emp.id }).first();
  req.employeePermissions = {
    work_monitoring_enabled: Boolean(perms?.work_monitoring_enabled),
    task_monitoring_enabled: Boolean(perms?.task_monitoring_enabled),
    can_view_exam_results: perms ? Boolean(perms.can_view_exam_results) : true,
  };
  next();
}

export function requireEmployeePermission(perm: 'work_monitoring' | 'task_monitoring' | 'any_monitoring') {
  return (req: Request, res: Response, next: NextFunction) => {
    const p = req.employeePermissions;
    if (!p) return res.status(403).json({ error: 'Permission context missing' });
    if (perm === 'work_monitoring' && !p.work_monitoring_enabled) {
      return res.status(403).json({ error: 'Work Monitoring access is not enabled for your account' });
    }
    if (perm === 'task_monitoring' && !p.task_monitoring_enabled) {
      return res.status(403).json({ error: 'Task Monitoring access is not enabled for your account' });
    }
    if (perm === 'any_monitoring' && !p.work_monitoring_enabled && !p.task_monitoring_enabled) {
      return res.status(403).json({ error: 'Monitoring access is not enabled for your account' });
    }
    next();
  };
}

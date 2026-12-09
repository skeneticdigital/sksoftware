import React from 'react';
import {
  LayoutDashboard,
  Users,
  Clock,
  ClipboardCheck,
  Video,
  FileCheck2,
  BarChart3,
  Settings,
} from 'lucide-react';
import { DashboardLayout, NavItem } from '../../components/DashboardLayout';

const adminNav: NavItem[] = [
  { label: 'Overview', path: '/admin/dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { label: 'Users', path: '/admin/users', icon: <Users className="w-4 h-4" /> },
  { label: 'Attendance & GPS', path: '/admin/attendance', icon: <Clock className="w-4 h-4" /> },
  { label: 'Work Monitoring', path: '/admin/monitoring', icon: <ClipboardCheck className="w-4 h-4" /> },
  { label: 'Videos', path: '/admin/videos', icon: <Video className="w-4 h-4" /> },
  { label: 'Online Exams', path: '/admin/exams', icon: <FileCheck2 className="w-4 h-4" /> },
  { label: 'Reports & Exports', path: '/admin/reports', icon: <BarChart3 className="w-4 h-4" /> },
  { label: 'Settings', path: '/admin/settings', icon: <Settings className="w-4 h-4" /> },
];

export const AdminShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <DashboardLayout title={title} navItems={adminNav}>
    {children}
  </DashboardLayout>
);

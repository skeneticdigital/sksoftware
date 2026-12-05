import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Clock,
  ClipboardList,
  Activity,
  Video,
  User,
} from 'lucide-react';
import { DashboardLayout, NavItem } from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

const DEFAULT_MODULES = {
  dashboard: true,
  attendance: true,
  tasks: true,
  work_monitoring: true,
  videos: true,
  profile: true,
};

export const EmployeeShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user } = useAuth();
  const perms = user?.permissions;
  const [visibleModules, setVisibleModules] = useState<Record<string, boolean>>(DEFAULT_MODULES);

  useEffect(() => {
    api.get('/settings/company')
      .then((res) => {
        const raw = res.data?.settings?.employee_visible_modules;
        if (raw) {
          setVisibleModules({ ...DEFAULT_MODULES, ...JSON.parse(raw) });
        }
      })
      .catch(() => {});
  }, []);

  const navItems: NavItem[] = [];

  if (visibleModules.dashboard) {
    navItems.push({ label: 'Dashboard', path: '/employee/dashboard', icon: <LayoutDashboard className="w-4 h-4" /> });
  }
  if (visibleModules.attendance) {
    navItems.push({ label: 'My Attendance', path: '/employee/attendance', icon: <Clock className="w-4 h-4" /> });
  }
  if (visibleModules.videos) {
    navItems.push({ label: 'Training Videos', path: '/employee/videos', icon: <Video className="w-4 h-4" /> });
  }
  if (visibleModules.tasks && perms?.task_monitoring_enabled) {
    navItems.push({ label: 'My Tasks', path: '/employee/tasks', icon: <ClipboardList className="w-4 h-4" /> });
  }
  if (visibleModules.work_monitoring && perms?.work_monitoring_enabled) {
    navItems.push({ label: 'Work Monitoring', path: '/employee/work-monitoring', icon: <Activity className="w-4 h-4" /> });
  }
  if (visibleModules.profile) {
    navItems.push({ label: 'My Profile & Password', path: '/employee/profile', icon: <User className="w-4 h-4" /> });
  }

  return (
    <DashboardLayout title={title} navItems={navItems}>
      {children}
    </DashboardLayout>
  );
};

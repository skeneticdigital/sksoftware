import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminLogin } from './pages/auth/AdminLogin';
import { EmployeeLogin } from './pages/auth/EmployeeLogin';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminEmployees } from './pages/admin/AdminEmployees';
import { AdminAttendance } from './pages/admin/AdminAttendance';
import { AdminWorkMonitoring } from './pages/admin/AdminWorkMonitoring';
import { AdminQuestionBank } from './pages/admin/AdminQuestionBank';
import { AdminTests } from './pages/admin/AdminTests';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminSettings } from './pages/admin/AdminSettings';
import { EmployeeDashboard } from './pages/employee/EmployeeDashboard';
import { EmployeeAttendance } from './pages/employee/EmployeeAttendance';
import { EmployeeTasks } from './pages/employee/EmployeeTasks';
import { EmployeeTests } from './pages/employee/EmployeeTests';
import { TakeExam } from './pages/employee/TakeExam';
import { EmployeeProfile } from './pages/employee/EmployeeProfile';

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-500">Loading...</div>;
  if (!user || user.userType !== 'admin') return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
};

const EmployeeRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-500">Loading...</div>;
  if (!user || user.userType !== 'employee') return <Navigate to="/employee/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/employee/login" replace />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/employee/login" element={<EmployeeLogin />} />

          {/* Admin Protected Routes */}
          <Route path="/admin/dashboard" element={<AdminRoute><AdminOverview /></AdminRoute>} />
          <Route path="/admin/employees" element={<AdminRoute><AdminEmployees /></AdminRoute>} />
          <Route path="/admin/attendance" element={<AdminRoute><AdminAttendance /></AdminRoute>} />
          <Route path="/admin/monitoring" element={<AdminRoute><AdminWorkMonitoring /></AdminRoute>} />
          <Route path="/admin/questions" element={<AdminRoute><AdminQuestionBank /></AdminRoute>} />
          <Route path="/admin/tests" element={<AdminRoute><AdminTests /></AdminRoute>} />
          <Route path="/admin/reports" element={<AdminRoute><AdminReports /></AdminRoute>} />
          <Route path="/admin/settings" element={<AdminRoute><AdminSettings /></AdminRoute>} />

          {/* Employee Protected Routes */}
          <Route path="/employee/dashboard" element={<EmployeeRoute><EmployeeDashboard /></EmployeeRoute>} />
          <Route path="/employee/attendance" element={<EmployeeRoute><EmployeeAttendance /></EmployeeRoute>} />
          <Route path="/employee/tasks" element={<EmployeeRoute><EmployeeTasks title="My Assigned Tasks" /></EmployeeRoute>} />
          <Route path="/employee/work-monitoring" element={<EmployeeRoute><EmployeeTasks title="Work Monitoring" /></EmployeeRoute>} />
          <Route path="/employee/tests" element={<EmployeeRoute><EmployeeTests /></EmployeeRoute>} />
          <Route path="/employee/exam/:testId" element={<EmployeeRoute><TakeExam /></EmployeeRoute>} />
          <Route path="/employee/profile" element={<EmployeeRoute><EmployeeProfile /></EmployeeRoute>} />

          <Route path="*" element={<Navigate to="/employee/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;

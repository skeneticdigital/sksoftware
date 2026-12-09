import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastContainer } from './components/ToastContainer';
import { AdminLogin } from './pages/auth/AdminLogin';
import { EmployeeLogin } from './pages/auth/EmployeeLogin';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminEmployees } from './pages/admin/AdminEmployees';
import { AdminAttendance } from './pages/admin/AdminAttendance';
import { AdminWorkMonitoring } from './pages/admin/AdminWorkMonitoring';
import { AdminVideos } from './pages/admin/AdminVideos';
import { AdminExams } from './pages/admin/AdminExams';
import { AdminReports } from './pages/admin/AdminReports';
import { AdminSettings } from './pages/admin/AdminSettings';
import { CandidateLogin } from './pages/candidate/CandidateLogin';
import { CandidateExam } from './pages/candidate/CandidateExam';
import { EmployeeDashboard } from './pages/employee/EmployeeDashboard';
import { EmployeeAttendance } from './pages/employee/EmployeeAttendance';
import { EmployeeTasks } from './pages/employee/EmployeeTasks';
import { EmployeeVideos } from './pages/employee/EmployeeVideos';
import { EmployeeProfile } from './pages/employee/EmployeeProfile';

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-500">Loading...</div>;
  if (!user || user.userType !== 'admin') return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
};

const UserRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-500">Loading...</div>;
  if (!user || user.userType !== 'employee') return <Navigate to="/user/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ToastContainer />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/user/login" replace />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/user/login" element={<EmployeeLogin />} />
          <Route path="/employee/login" element={<Navigate to="/user/login" replace />} />

          {/* Admin Protected Routes */}
          <Route path="/admin/dashboard" element={<AdminRoute><AdminOverview /></AdminRoute>} />
          <Route path="/admin/users" element={<AdminRoute><AdminEmployees /></AdminRoute>} />
          <Route path="/admin/employees" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/attendance" element={<AdminRoute><AdminAttendance /></AdminRoute>} />
          <Route path="/admin/monitoring" element={<AdminRoute><AdminWorkMonitoring /></AdminRoute>} />
          <Route path="/admin/videos" element={<AdminRoute><AdminVideos /></AdminRoute>} />
          <Route path="/admin/exams" element={<AdminRoute><AdminExams /></AdminRoute>} />
          <Route path="/admin/reports" element={<AdminRoute><AdminReports /></AdminRoute>} />
          <Route path="/admin/settings" element={<AdminRoute><AdminSettings /></AdminRoute>} />

          {/* Candidate Examination Portal Routes */}
          <Route path="/candidate/login" element={<CandidateLogin />} />
          <Route path="/candidate/portal" element={<CandidateLogin />} />
          <Route path="/exam/:accessToken" element={<CandidateExam />} />

          {/* User Protected Routes */}
          <Route path="/user/dashboard" element={<UserRoute><EmployeeDashboard /></UserRoute>} />
          <Route path="/user/attendance" element={<UserRoute><EmployeeAttendance /></UserRoute>} />
          <Route path="/user/videos" element={<UserRoute><EmployeeVideos /></UserRoute>} />
          <Route path="/user/tasks" element={<UserRoute><EmployeeTasks title="My Assigned Tasks" /></UserRoute>} />
          <Route path="/user/work-monitoring" element={<UserRoute><EmployeeTasks title="Work Monitoring" /></UserRoute>} />
          <Route path="/user/profile" element={<UserRoute><EmployeeProfile /></UserRoute>} />

          {/* Legacy redirects */}
          <Route path="/employee/dashboard" element={<Navigate to="/user/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/user/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;

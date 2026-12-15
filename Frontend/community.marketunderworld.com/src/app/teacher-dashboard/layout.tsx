"use client"

import React from 'react';
import { TeacherSidebar } from '@/components/admin/teacher-sidebar';
import { DashboardShell } from '@/components/admin/dashboard-shell';

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell sidebar={<TeacherSidebar />}>{children}</DashboardShell>;
}
